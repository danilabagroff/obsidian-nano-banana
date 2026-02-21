import { App, PluginSettingTab, Setting } from "obsidian";
import type NanoObsidianPlugin from "./main";

export class NanoObsidianSettingTab extends PluginSettingTab
{
  plugin: NanoObsidianPlugin;

  constructor(app: App, plugin: NanoObsidianPlugin)
  {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void
  {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "NanoBanana Settings" });
    containerEl.createEl
    (
      "p",
      {
        text: "AI-powered image editing using Google Gemini API (Nano Banana). Right-click any image in your vault to get started.",
        cls: "nano-obsidian-subtitle",
      }
    );

    new Setting(containerEl)
    .setName("Gemini API Key")
    .setDesc("Your Google Gemini API key. Get one at aistudio.google.com. Stored locally — not synced via Obsidian Sync.")
    .addText
    (
      (text) =>
      {
        text
        .setPlaceholder("Enter your Gemini API key...")
        .setValue(this.plugin.settings.geminiApiKey)
        .onChange
        (
          async (value) =>
          {
            this.plugin.settings.geminiApiKey = value.trim();
            await this.plugin.saveSettings();
          }
        );
        text.inputEl.type = "password";
        text.inputEl.autocomplete = "off";
        text.inputEl.style.width = "100%";
      }
    );

    // --- Model selection ---
    new Setting(containerEl)
    .setName("Custom model ID")
    .setDesc('Enter the exact Gemini model ID. Use ListModels API to see available models.')
    .addText
    (
      (text) =>
      {
        text
          .setPlaceholder("gemini-2.5-flash-image")
          .setValue(this.plugin.settings.modelId)
          .onChange
          (
            async (value) =>
            {
              this.plugin.settings.modelId = value.trim();
              await this.plugin.saveSettings();
            }
          );
        text.inputEl.style.width = "100%";
      }
    );

    containerEl.createEl("hr");

    // --- Image output settings ---
    new Setting(containerEl)
    .setName("Save as copy")
    .setDesc("When enabled, saves the edited image as a new file (e.g., image-edited.png). When disabled, overwrites the original image.")
    .addToggle
    (
      (toggle) =>
      {
        toggle
          .setValue(this.plugin.settings.saveAsCopy)
          .onChange
          (
            async (value) =>
            {
              this.plugin.settings.saveAsCopy = value;
              await this.plugin.saveSettings();
            }
          );
      }
    );

    new Setting(containerEl)
    .setName("Output format")
    .setDesc("File format for the edited image. Note: Gemini always returns PNG internally; this controls the saved file extension.")
    .addDropdown
    (
      (drop) =>
      {
        drop
        .addOption("png", "PNG")
        .addOption("jpeg", "JPEG")
        .setValue(this.plugin.settings.outputFormat)
        .onChange
        (
          async (value: string) =>
          {
            this.plugin.settings.outputFormat = value as "png" | "jpeg";
            await this.plugin.saveSettings();
          }
        );
      }
    );

    containerEl.createEl("hr");
    containerEl.createEl("h3", { text: "Usage" });
    const usageList = containerEl.createEl("ul");
    usageList.createEl("li", { text: "Embed an image in any note using ![[image.png]] or ![](image.png)" });
    usageList.createEl("li", { text: "Switch to Reading View or Live Preview mode" });
    usageList.createEl("li", { text: "Right-click the rendered image" });
    usageList.createEl("li", { text: 'Select "Edit with AI (NanoObsidian)"' });
    usageList.createEl("li", { text: "Enter your editing prompt and click Edit Image" });
  }
}
