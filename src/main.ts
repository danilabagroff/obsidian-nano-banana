import { App, Menu, Notice, Plugin, TFile, normalizePath } from "obsidian";
import { NanoObsidianSettings, DEFAULT_SETTINGS } from "./types";
import { GeminiService } from "./GeminiService";
import { ImagePromptModal } from "./ImagePromptModal";
import { NanoObsidianSettingTab } from "./NanoObsidianSettingTab";

export default class NanoObsidianPlugin extends Plugin
{
  settings!: NanoObsidianSettings;
  private geminiService: GeminiService | null = null;

  async onload(): Promise<void>
  {
    await this.loadSettings();
    this.initGeminiService();
    this.addSettingTab(new NanoObsidianSettingTab(this.app, this));
    this.registerImageContextMenu();
    this.addCommand
    (
      {
        id: "open-image-editor",
        name: "Edit focused image with AI",
        callback: () =>
        {
          new Notice("nano-banana: Right-click on an image to edit it with AI.", 4000);
        },
      }
    );
  }

  onunload(): void
  {
    // Cleanup is handled automatically by registerDomEvent
  }

  private initGeminiService(): void
  {
    if (this.settings.geminiApiKey) {
      this.geminiService = new GeminiService(this.settings.geminiApiKey);
    } else {
      this.geminiService = null;
    }
  }

  async loadSettings(): Promise<void>
  {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings(): Promise<void>
  {
    await this.saveData(this.settings);
    this.initGeminiService();
  }

  /**
   * Registers a capture-phase contextmenu listener on the document.
   * This is the reliable way to detect right-clicks on embedded images in Obsidian,
   * because workspace.on("editor-menu") fires based on cursor position, not the
   * actual DOM element clicked.
   */
  private registerImageContextMenu(): void
  {
    this.registerDomEvent
    (
      document,
      "contextmenu",
      (event: MouseEvent) =>
      {
        const target = event.target as HTMLElement;
        const imgEl = this.findImageElement(target);
        if (!imgEl) {
          return;
        }

        const tfile = this.resolveImageTFile(imgEl);
        if (!tfile) {
          return;
        }

        event.preventDefault();
        event.stopPropagation();

        const menu = new Menu();
        menu.addItem
        (
          (item) =>
          {
            item
              .setTitle("Edit with Gemini (nano-banana)")
              .setIcon("wand-glyph")
              .onClick(() => this.triggerImageEdit(tfile))
            ;
          }
        );
        menu.showAtMouseEvent(event);
      },
      true // capture phase — intercept before Obsidian's own handlers
    );
  }

  /**
   * Walks up the DOM from the click target to find an <img> element.
   * Returns null if no <img> is found within 5 levels.
   */
  private findImageElement(el: HTMLElement): HTMLImageElement | null
  {
    let current: HTMLElement | null = el;
    let depth = 0;
    while (current && depth < 5) {
      if (current.tagName === "IMG") {
        return current as HTMLImageElement;
      }
      current = current.parentElement;
      depth++;
    }
    return null;
  }

  /**
   * Converts an Obsidian internal "app://" image URL back to a vault TFile.
   *
   * Obsidian renders embedded images as:
   *   <img src="app://local/ENCODED_BASE_PATH/vault-relative/path.png?timestamp">
   *
   * Algorithm:
   * 1. Strip the "app://[host]/" prefix and "?timestamp" suffix
   * 2. decodeURIComponent to unescape path encoding
   * 3. Get vault base path via adapter.getBasePath()
   * 4. Subtract base path to get vault-relative path
   * 5. Look up TFile via vault.getAbstractFileByPath()
   */
  private resolveImageTFile(imgEl: HTMLImageElement): TFile | null
  {
    const src = imgEl.src;
    if (!src || !src.startsWith("app://")) {
      return null;
    }
    try {
      // Remove protocol+host prefix, e.g. "app://local1234567890/"
      const withoutProtocol = src.replace(/^app:\/\/[^/]+\//, "");
      // Remove query string timestamp
      const withoutQuery = withoutProtocol.split("?")[0];
      // Decode percent-encoding in path
      const decoded = decodeURIComponent(withoutQuery);

      // Get vault base path (absolute filesystem path)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const adapter = this.app.vault.adapter as any;
      const basePath: string = adapter.getBasePath();

      const normalizedBase = normalizePath(basePath);
      const normalizedDecoded = normalizePath(decoded);

      let vaultRelPath = normalizedDecoded;
      if (vaultRelPath.startsWith(normalizedBase)) {
        vaultRelPath = vaultRelPath.slice(normalizedBase.length);
      }
      // Remove leading slash
      vaultRelPath = vaultRelPath.replace(/^\//, "");
      const file = this.app.vault.getAbstractFileByPath(vaultRelPath);
      return (file instanceof TFile) ? file : null;
    } catch {
      return null;
    }
  }

  /**
   * Main image editing entry point:
   * 1. Validate API key
   * 2. Open prompt modal
   * 3. On submit: perform the edit
   */
  private triggerImageEdit(imageFile: TFile): void
  {
    if (!this.settings.geminiApiKey || !this.geminiService) {
      new Notice("NanoObsidian: No Gemini API key configured.\nGo to Settings > NanoObsidian to add your key.", 6000);
      return;
    }
    new ImagePromptModal
    (
      this.app,
      async (prompt: string) =>
      {
        await this.performImageEdit(imageFile, prompt);
      }
    ).open();
  }

  /**
   * Reads the image, sends to Gemini, writes the result back to the vault.
   */
  private async performImageEdit(imageFile: TFile, prompt: string): Promise<void>
  {
    const notice = new Notice("", 0);
    // noticeEl is available at runtime but not in official TS types
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (notice as any).noticeEl.innerHTML = `
      <div class="nano-obsidian-loading">
        <div class="nano-obsidian-spinner"></div>
        <span>Editing image with AI...</span>
      </div>
    `;

    try {
      // 1. Read the image binary from the vault
      const imageBuffer = await this.app.vault.readBinary(imageFile);

      // 2. Determine MIME type from file extension
      const mimeType = this.getMimeType(imageFile.extension);

      // 3. Resolve effective model ID (custom or preset)
      const modelId = this.settings.modelId.trim();

      if (!modelId) {
        throw new Error("No model ID set. Go to Settings > NanoObsidian and configure a model.");
      }

      // 4. Call Gemini API
      const result = await this.geminiService!.editImage(imageBuffer, mimeType, prompt, modelId);

      // 5. Convert base64 response back to ArrayBuffer
      const resultBuffer = this.geminiService!.base64ToArrayBuffer(result.base64Data);

      // 6. Determine output path
      const outputPath = this.getOutputPath(imageFile);

      // 7. Write to vault
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (this.app.vault.adapter as any).writeBinary(outputPath, resultBuffer);

      notice.hide();
      new Notice(`Notice: Image saved to "${outputPath}"`, 5000);
    } catch (error) {
      notice.hide();
      console.error("Error:", error);
      const message = error instanceof Error ? error.message : String(error);
      new Notice(`Error: ${message}`, 8000);
    }
  }

  private getMimeType(extension: string): string
  {
    const map: Record<string, string> =
    {
      png:  "image/png",
      jpg:  "image/jpeg",
      jpeg: "image/jpeg",
      gif:  "image/gif",
      webp: "image/webp",
    };
    return map[extension.toLowerCase()] ?? "image/png";
  }

  /**
   * Computes the output file path.
   * If saveAsCopy is true, appends "-edited" before the extension.
   * Otherwise returns the same path (overwrite).
   */
  private getOutputPath(originalFile: TFile): string
  {
    const ext = this.settings.outputFormat === "jpeg" ? "jpg" : "png";
    const baseName = originalFile.basename;
    const dir = originalFile.parent?.path ?? "";
    if (this.settings.saveAsCopy) {
      const newName = `${baseName}-edited.${ext}`;
      return dir ? normalizePath(`${dir}/${newName}`) : newName;
    } else {
      const newName = `${baseName}.${ext}`;
      return dir ? normalizePath(`${dir}/${newName}`) : newName;
    }
  }
}
