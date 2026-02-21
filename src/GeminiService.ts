import { GoogleGenAI } from "@google/genai";

export interface GeminiImageResult
{
  base64Data: string;
  mimeType: string;
}

export class GeminiService
{
  private ai: GoogleGenAI;

  constructor(apiKey: string)
  {
    this.ai = new GoogleGenAI({ apiKey });
  }

  /**
   * Converts an ArrayBuffer (from vault.readBinary) to a base64 string.
   * Uses chunked approach to avoid call stack overflow on large images.
   */
  arrayBufferToBase64(buffer: ArrayBuffer): string
  {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const chunkSize = 8192;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode(...chunk);
    }
    return btoa(binary);
  }

  /**
   * Converts a base64 string back to an ArrayBuffer for vault.writeBinary.
   */
  base64ToArrayBuffer(base64: string): ArrayBuffer
  {
    const binaryString = atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  }

  /**
   * Sends the image + text prompt to Gemini for editing.
   * The model ID is passed in from settings (user-selectable).
   * Returns the base64 image data and mimeType from the response.
   */
  async editImage(imageBuffer: ArrayBuffer, mimeType: string, prompt: string, modelId: string): Promise<GeminiImageResult>
  {
    const base64Image = this.arrayBufferToBase64(imageBuffer);
    const response = await this.ai.models.generateContent
    (
      {
        model: modelId,
        contents:
        [
          {
            parts:
            [
              { text: prompt },
              {
                inlineData: {mimeType: mimeType, data: base64Image},
              },
            ],
          },
        ],
        config:
        {
          responseModalities: ["TEXT", "IMAGE"],
        },
      }
    );

    const candidates = response.candidates;
    if (!candidates || candidates.length === 0) {
      throw new Error("Gemini returned no candidates.");
    }

    const parts = candidates[0].content?.parts;
    if (!parts) {
      throw new Error("Gemini response has no content parts.");
    }

    for (const part of parts) {
      if (part.inlineData?.data && part.inlineData?.mimeType) {
        return {
          base64Data: part.inlineData.data,
          mimeType: part.inlineData.mimeType,
        };
      }
    }

    throw new Error
    (
      "Gemini did not return an image. " +
      "The model may have only returned text. " +
      "Try rephrasing your prompt to explicitly request an image output."
    );
  }
}
