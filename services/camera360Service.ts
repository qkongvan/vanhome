import { GenerateContentResponse } from "@google/genai";
import { CameraState, AdvancedSettings } from "../types";
import { buildCameraPrompt } from "../utils/camera360";
import { getAiClient } from "./keyService";

export async function editImageCamera(
  imageSource: string,
  camera: CameraState,
  settings: AdvancedSettings
): Promise<string> {
  const ai = getAiClient('image');
  const promptText = buildCameraPrompt(camera.azimuth, camera.elevation, camera.distance);
  
  const systemInstruction = `
    You are an expert AI image editor specializing in 3D scene perspective transformation.
    Your task is to treat the input image as a complete 3D scene and re-render it from a new camera viewpoint.
    
    CRITICAL OBJECTIVES:
    1. SCENE COHERENCE: The ENTIRE image (including subjects, objects, and background/environment) must be rotated and transformed together according to the azimuth and elevation angles.
    2. PERSPECTIVE ACCURACY: If the camera moves (e.g., from front to side), the perspective of everything in the frame—vases, furniture, landscape, or people—must change consistently to match the new viewing angle. 
    3. PRESERVATION: Maintain the identity, style, lighting, and core details of everything in the image. Do not replace the scene; transform its perspective.
    4. SUBJECT HANDLING: If there is a person, ensure they adapt to the new angle naturally. If facing the camera, they should have a bright smile showing teeth.
  `;

  const base64Data = imageSource.split(",")[1];
  const mimeType = imageSource.split(";")[0].split(":")[1];

  const contents = {
    parts: [
      { inlineData: { data: base64Data, mimeType } },
      { text: `Re-render this entire image/scene from the following 3D camera angle: ${promptText}. 
               Ensure that BOTH the subject and the entire background context are perfectly aligned with this new perspective. 
               The transformation must be a spatial rotation of the whole composition.` }
    ]
  };

  const response: GenerateContentResponse = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents,
    config: {
      systemInstruction,
      temperature: 1.0,
      seed: settings.randomizeSeed ? Math.floor(Math.random() * 2147483647) : settings.seed,
    }
  });

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) {
      return `data:image/png;base64,${part.inlineData.data}`;
    }
  }

  throw new Error("No image generated from API");
}
