import { App, Modal, Setting, ButtonComponent } from "obsidian";

export class ImagePromptModal extends Modal
{
  private prompt: string = "";
  private onSubmit: (prompt: string) => void;
  private textAreaEl!: HTMLTextAreaElement;

  constructor(app: App, onSubmit: (prompt: string) => void)
  {
    super(app);
    this.onSubmit = onSubmit;
  }

  onOpen(): void
  {
    const { contentEl } = this;

    contentEl.createEl("h2", { text: "Edit Image with AI" });
    contentEl.createEl("p", {text: "Describe how you want to modify the image.", cls: "nano-obsidian-subtitle"});

    this.textAreaEl = contentEl.createEl("textarea", {cls: "nano-obsidian-prompt-input"});
    this.textAreaEl.setAttribute("placeholder", 'e.g. "Remove the background", "Convert to pencil sketch", "Make it look like an oil painting"');
    this.textAreaEl.setAttribute("rows", "4");
    this.textAreaEl.focus();

    this.textAreaEl.addEventListener
    (
      "keydown",
      (evt: KeyboardEvent) =>
      {
        if (evt.key === "Enter" && (evt.ctrlKey || evt.metaKey)) {
          evt.preventDefault();
          this.handleSubmit();
        }
      }
    );

    this.textAreaEl.addEventListener
    (
      "input",
      () =>
      {
        this.prompt = this.textAreaEl.value;
        this.textAreaEl.classList.remove("nano-obsidian-error");
      }
    );

    new Setting(contentEl)
    .addButton
    (
      (btn: ButtonComponent) =>
      {
        btn
          .setButtonText("Edit Image")
          .setCta()
          .onClick(() => this.handleSubmit());
      }
    )
    .addButton
    (
      (btn: ButtonComponent) =>
      {
        btn.setButtonText("Cancel").onClick(() => this.close());
      }
    );

    contentEl.createEl
    (
      "p",
      {
        text: "Tip: Press Ctrl+Enter (or Cmd+Enter on Mac) to submit.",
        cls: "nano-obsidian-hint",
      }
    );
  }

  private handleSubmit(): void
  {
    const trimmed = this.prompt.trim();
    if (!trimmed) {
      this.textAreaEl.classList.add("nano-obsidian-error");
      this.textAreaEl.setAttribute("placeholder", "Please enter a prompt first.");
      return;
    }
    this.close();
    this.onSubmit(trimmed);
  }

  onClose(): void
  {
    this.contentEl.empty();
  }
}
