export interface NanoObsidianSettings
{
  geminiApiKey: string;
  saveAsCopy: boolean;
  outputFormat: "png" | "jpeg";
  modelId: string;
}

export const DEFAULT_SETTINGS: NanoObsidianSettings =
{
  geminiApiKey: "",
  saveAsCopy: true,
  outputFormat: "png",
  modelId: "gemini-2.5-flash-image",
};
