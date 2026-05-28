import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import { ScriptParts } from "../types";
import { getAiClient, callWithRetry, callWithAiFallback } from "./keyService";
import { getScriptLengthInstruction, getPersonaContext, getLanguageLabel } from "../utils/languageUtils";

const cleanJsonResponse = (text: string) => {
  return text.replace(/```json|```/g, "").trim();
};

const SHOPEE_8S_HOOKS: string[] = [];


export const fileToGenerativePart = async (file: File) => {
  return new Promise<{ mimeType: string, data: string }>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve({ mimeType: file.type, data: (reader.result as string).split(',')[1] });
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

const getVoiceDetailedInstruction = (voiceLabel: string) => {
  const isNorth = voiceLabel.includes("Bắc");
  
  const dialectInstruction = isNorth ? `
    VĂN PHONG MIỀN BẮC (HÀ NỘI):
    - Sử dụng từ đệm: "nhé", "ạ", "thế", "đấy", "vậy", "vâng", "chứ".
    - Cách dùng từ: "không", "vẫn", "thế này".
    - TUYỆT ĐỐI KHÔNG dùng các từ miền Nam như: nha, nè, nghen, thiệt, hông, vầy, bển, trển.
  ` : `
    VĂN PHONG MIỀN NAM (SÀI GÒN):
    - Sử dụng từ đệm: "nha", "nè", "nghen", "hen", "đó", "vầy", "nghen", "ha".
    - Cách dùng từ: "hông" (thay cho không), "thiệt" (thay cho thật), "dễ thương dữ thần", "hết sảy".
    - TUYỆT ĐỐI KHÔNG dùng các từ miền Bắc như: nhé, ạ, thế, đấy, chả, vâng.
  `;

  const mapping: Record<string, string> = {
    "Giọng Bắc 20-40 tuổi": "20-40 tuổi, giọng miền Bắc, năng động, nhịp độ nhanh, vui vẻ, tông cao, hào hứng.",
    "Giọng Nam 20-40 tuổi": "20-40 tuổi, giọng miền Nam, năng động, nhịp độ nhanh, vui vẻ, tông cao, hào hứng.",
    "Giọng Bắc 50-60 tuổi": "50-60 tuổi, giọng miền Bắc, giọng trầm, vang, ổn định, uy quyền, đáng tin cậy.",
    "Giọng Nam 50-60 tuổi": "50-60 tuổi, giọng miền Nam, giọng trầm, vang, ổn định, uy quyền, đáng tin cậy.",
    "Giọng Bắc 60-80 tuổi": "60-80 tuổi, giọng miền Bắc, khàn, hào sảng, chân chất, thực tế.",
    "Giọng Nam 60-80 tuổi": "60-80 tuổi, giọng miền Nam, khàn, hào sảng, chân chất, thực tế."
  };
  
  return (mapping[voiceLabel] || voiceLabel) + "\n" + dialectInstruction;
};

export const extractOutfitImage = async (outfitPart: any): Promise<string> => {
  const ai = getAiClient('image');
  const prompt = `
    Tạo một hình ảnh chụp ảnh sản phẩm chuyên nghiệp CHỈ bao gồm trang phục được hiển thị trong ảnh tham chiếu.
    1. XÓA hoàn toàn người/nhân vật.
    2. XÓA hoàn toàn bối cảnh.
    3. Trang phục phải được hiển thị một mình trên nền trắng tinh khiết (#FFFFFF).
    4. Giữ nguyên chính xác hoa văn, màu sắc và kết cấu của quần áo 100%.
    5. Sắp xếp quần áo tự nhiên như thể trên một ma-nơ-canh tàng hình hoặc đặt trên mặt phẳng sạch sẽ.
    6. Đảm bảo kết quả là một hình ảnh sắc nét, chất lượng cao chỉ chứa quần áo.
  `;
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: { parts: [{ text: prompt }, { inlineData: outfitPart }] }
    });
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData?.data) return `data:image/png;base64,${part.inlineData.data}`;
    }
    throw new Error("Thất bại");
  } catch (error) { 
    console.error("Lỗi trích xuất ảnh trang phục:", error);
    throw error; 
  }
};

export const generateShopee8sScript = async (productName: string, usp: string, voice: string, addressing: string, gender: string, language: string = 'vi'): Promise<ScriptParts> => {
  const voiceDetail = getVoiceDetailedInstruction(voice);
  const targetLang = getLanguageLabel(language);
  const { persona, context } = getPersonaContext(language);
  const lengthInstruction = getScriptLengthInstruction(language);

  const scriptRules = `
  QUY TẮC # KỸ THUẬT VIẾT (BẮT BUỘC):
  - Hãy tạo ra 1 kịch bản gồm 3 cảnh khác nhau ứng với v1, v2, v3.
  - Cho MỖI CẢNH (từng key v1, v2, v3 tách biệt): kịch bản lời thoại phải tuân thủ nghiêm ngặt kỹ thuật viết sau:
    1. Cảnh báo/Vấn đề: Đánh ngay vào nỗi sợ hãi hoặc sự bất tiện cực độ ở 2 giây đầu.
    2. Cực đoan hóa: Dùng các từ ngữ mạnh mẽ nhất để mô tả sự tệ hại hoặc hữu dụng.
    3. Giới thiệu sản phẩm: Giới thiệu sản phẩm là giải pháp hoàn mỹ.
    4. Cụ thể cảm giác: Đặc tả cảm nhận cụ thể về xúc giác (mềm, mượt, mát, dẻo) hoặc thị giác (sáng bóng, óng ánh, góc cạnh đẹp).
    5. Khớp nối bối cảnh: Gắn sản phẩm chặt chẽ vào tình huống sinh hoạt thực tế.
    6. CTA (Kêu gọi hành động): 
       - Ở Cảnh 2 (tức là chỉ nằm trong v2), câu nói bắt buộc LUÔN LUÔN hoàn thành là "tham khảo ngay và follow em nhé" ở cuối câu, tuyệt đối giữ nguyên không thay đổi bất kỳ ký tự nào.
       - Các cảnh khác (v1, v3) thì KHÔNG có câu CTA này.
       
  - LƯU Ý KỸ THUẬT TỪ CẢM THÁN NGẮN: Ở mục 1, 2, 3, 4, hãy bắt buộc nhồi nhét xen kẽ các từ cảm thán ngắn từ 2-5 chữ cách nhau bởi dấu chấm ".". Ví dụ: "Kinh khủng quá. Rất khó chịu. Sốc thực sự. Tuyệt vời."
  
  YÊU CẦU KỸ THUẬT ĐỘ DÀI (BẮT BUỘC, KHÔNG ĐƯỢC SAI LỆCH):
  - Độ dài của mỗi lời thoại cho TỪNG cảnh riêng lẻ (tức là chuỗi ký tự của các key v1, v2, v3 độc lập) BẮT BUỘC phải nằm trong khoảng từ 165 đến 180 ký tự (đếm chi tiết từng chữ cái, dấu câu và khoảng trắng dấu cách).
  - Không được ít hơn 165 ký tự, không được nhiều hơn 180 ký tự. Bằng mọi giá hãy đếm thật kỹ và tạo ra độ dài chuẩn xác 100%. Nếu thiếu ký tự, hãy kéo dài câu diễn giải; nếu dư ký tự, hãy dồn từ ngữ lại gọn gàng.
  `;

  const prompt = `Bạn là chuyên gia siêu KOC viết kịch bản quảng cáo triệu views chuyên nghiệp hàng đầu Shopee.
  Nhiệm vụ: Hãy tạo ra kịch bản đối thoại bằng tiếng Việt cho 1 video ngắn từ sản phẩm "${productName}". Video gồm 3 cảnh (v1, v2, v3).
  
  ${scriptRules}
  
  THÔNG TIN SẢN PHẨM & BỐI CẢNH:
  - Tên sản phẩm: "${productName}".
  - USP độc quyền: "${usp}".
  - Nhân vật: ${persona}, Giới tính: ${gender}, Giọng nói & Văn phong: ${voiceDetail}.
  - Bối cảnh tình huống: ${context}.
  - KHAI THÁC XƯNG HÔ (BẮT BUỘC): Sử dụng đúng cặp xưng hô "${addressing}" (Người nói - Người nghe) xuyên suốt các lời thoại.
  - Ngôn ngữ trẻ trung, thu hút mạnh mẽ, tự nhiên, thuyết phục, đánh thẳng vào USP.
  - Không được dùng các từ cấm: Shopee, Lazada, Tiki, TikTok Shop.
  - Kết quả trả ra CHỈ chứa lời thoại đối thoại thuần túy, hoàn toàn không có ghi chú camera, không có bất kỳ ký hiệu cảnh nào bên ngoài.
  
  Hãy trả về duy nhất định dạng JSON sau: { "v1": "lời thoại cảnh 1", "v2": "lời thoại cảnh 2 có câu tham khảo ngay và follow em nhé", "v3": "lời thoại cảnh 3" }`;

  return callWithAiFallback(async (ai) => {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: { parts: [{ text: prompt }] },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: { 
            v1: { type: Type.STRING }, 
            v2: { type: Type.STRING }, 
            v3: { type: Type.STRING }
          },
          required: ["v1", "v2", "v3"]
        }
      }
    });
    const parsed = JSON.parse(cleanJsonResponse(response.text || '{}'));
    const prefix = `Video thực tế phong cách KOC Review dài 8 giây với chuyển động của nhân vật trôi chảy và hấp dẫn, điển hình của một người sáng tạo mạng xã hội chuyên nghiệp. 
Camera jump cut ngẫu nhiên mượt mà mỗi 2-3s vào sản phẩm hoặc nhân vật và không có bất kỳ hiệu ứng, cảnh cắt, chuyển cảnh hoặc thay đổi ánh sáng nào. 
Video có độ phân giải 4K ở tốc độ 60 khung hình/giây, với các chi tiết siêu chân thực và không có nhạc nền, không có âm thanh nào khác ngoài lời thoại của nhân vật. Duy trì sự nhất quán về hình ảnh 100% của sản phẩm, nhân vật, trang phục, không thay đổi hay làm biến dạng sản phẩm, bối cảnh giữ nguyên và tuyệt đối không rời khỏi sản phẩm trong suốt 8 giây. Pure raw footage, Clean plate.
Tuyệt đối không xuất hiện nội dung không phù hợp: chữ, văn bản, hình mờ, nút bấm, biểu tượng, giỏ hàng, lớp phủ đồ họa, biểu tượng cảm xúc, nút đăng ký...
Nhân vật ${gender} nói giọng Hà Nội Miền Bắc Việt Nam một cách tự nhiên với giọng hát nhép hoàn hảo theo lời thoại ${voice}:\n`; 
    
    return {
      v1: (parsed.v1 || '').trim(),
      v2: (parsed.v2 || '').trim(),
      v3: (parsed.v3 || '').trim()
    };
  }).catch((error) => {
    console.error("Lỗi tạo kịch bản Shopee 8s:", error);
    return { v1: '', v2: '', v3: '' };
  });
};

export const generateShopee8sScriptsBulk = async (
  products: { id: number, name: string, usp: string }[],
  voice: string,
  addressing: string,
  gender: string,
  language: string = 'vi'
): Promise<{ id: number, script: ScriptParts }[]> => {
  const voiceDetail = getVoiceDetailedInstruction(voice);
  const targetLang = getLanguageLabel(language);
  const { persona, context } = getPersonaContext(language);
  const lengthInstruction = getScriptLengthInstruction(language);

  const scriptRules = `
  QUY TẮC # KỸ THUẬT VIẾT (BẮT BUỘC):
  - Cho mỗi sản phẩm, bạn phải tạo ra 1 kịch bản quảng cáo gồm 3 cảnh khác nhau ứng với v1, v2, v3.
  - Cho MỖI CẢNH (từng key v1, v2, v3 độc lập) của từng sản phẩm: kịch bản lời thoại phải tuân thủ nghiêm ngặt kỹ thuật viết sau:
    1. Cảnh báo/Vấn đề: Đánh ngay vào sự bực bội hoặc việc bất tiện cực độ ở 2 giây đầu.
    2. Cực đoan hóa: Dùng các từ ngữ mạnh mẽ nhất để nâng tính nghiêm trọng của vấn đề hoặc tác dụng của giải pháp.
    3. Giới thiệu sản phẩm: Giới thiệu sản phẩm tương ứng trong danh sách để làm giải pháp.
    4. Cụ thể cảm giác: Đặc tả cảm nhận cụ thể về xúc giác (mềm, mượt, mát, dẻo) hoặc thị giác (sáng bóng, óng ánh, góc cạnh đẹp).
    5. Khớp nối bối cảnh: Gắn sản phẩm chặt chẽ vào tình huống thực tế thường ngày.
    6. CTA (Kêu gọi hành động): 
       - Ở Cảnh 2 (tức là chỉ nằm trong v2), câu nói bắt buộc LUÔN LUÔN hoàn thành là "tham khảo ngay và follow em nhé" ở cuối câu, tuyệt đối giữ nguyên không thay đổi bất kỳ ký tự nào.
       - Các cảnh khác (v1, v3) thì KHÔNG có câu CTA này.
       
  - LƯU Ý KỸ THUẬT TỪ CẢM THÁN NGẮN: Ở mục 1, 2, 3, 4, hãy bắt buộc nhồi nhét xen kẽ các từ cảm thán ngắn từ 2-5 chữ cách nhau bởi dấu chấm ".". Ví dụ: "Kinh khủng quá. Rất khó chịu. Sốc thực sự. Tuyệt vời."
  
  YÊU CẦU KỸ THUẬT ĐỘ DÀI (BẮT BUỘC, KHÔNG ĐƯỢC SAI LỆCH):
  - Độ dài của mỗi lời thoại cho TỪNG cảnh riêng lẻ (tức là chuỗi ký tự của các key v1, v2, v3 độc lập) BẮT BUỘC phải nằm trong khoảng từ 165 đến 180 ký tự (đếm chi tiết từng chữ cái, dấu câu và khoảng trắng dấu cách).
  - Không được ít hơn 165 ký tự, không được nhiều hơn 180 ký tự. Bằng mọi giá hãy đếm thật kỹ và tạo ra độ dài chuẩn xác 100%. Nếu thiếu ký tự, hãy kéo dài câu diễn giải; nếu dư ký tự, hãy dồn từ ngữ lại gọn gàng.
  `;

  const productList = products.map(p => `- ID ${p.id}: Sản phẩm "${p.name}", USP: "${p.usp}"`).join('\n');

  const prompt = `Bạn là chuyên gia siêu KOC viết kịch bản quảng cáo triệu views chuyên nghiệp hàng đầu Shopee.
  Nhiệm vụ: Hãy tạo ra kịch bản đối thoại bằng tiếng Việt cho 1 video ngắn gồm 3 cảnh khác nhau (v1, v2, v3) cho mỗi sản phẩm trong danh sách dưới đây.
  
  DANH SÁCH SẢN PHẨM:
  ${productList}
  
  ${scriptRules}
  
  THÔNG TIN CHUNG & BỐI CẢNH:
  - Nhân vật: ${persona}, Giới tính: ${gender}, Giọng nói & Văn phong: ${voiceDetail}.
  - Bối cảnh tình huống: ${context}.
  - KHAI THÁC XƯNG HÔ (BẮT BUỘC): Sử dụng đúng cặp xưng hô "${addressing}" xuyên suốt.
  - Ngôn ngữ trẻ trung, thu hút mạnh mẽ, tự nhiên, thuyết phục.
  - Không được dùng các từ cấm: Shopee, Lazada, Tiki, TikTok Shop.
  - Kết quả trả ra CHỈ chứa lời thoại đối thoại thuần túy, hoàn toàn không có ghi chú camera, không có bất kỳ ký hiệu cảnh nào bên ngoài.
  
  Hãy trả về duy nhất một mảng các đối tượng JSON sau:
  [
    { "id": 1, "v1": "lời thoại cảnh 1", "v2": "lời thoại cảnh 2 có câu tham khảo ngay và follow em nhé", "v3": "lời thoại cảnh 3" },
    ...
  ]`;

  return callWithAiFallback(async (ai) => {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: { parts: [{ text: prompt }] },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.INTEGER },
              v1: { type: Type.STRING },
              v2: { type: Type.STRING },
              v3: { type: Type.STRING }
            },
            required: ["id", "v1", "v2", "v3"]
          }
        }
      }
    });
    
    const results = JSON.parse(cleanJsonResponse(response.text || '[]'));
    const prefix = `Video thực tế phong cách KOC Review dài 8 giây với chuyển động của nhân vật trôi chảy và hấp dẫn, điển hình của một người sáng tạo mạng xã hội chuyên nghiệp. 
Camera jump cut ngẫu nhiên mượt mà mỗi 2-3s vào khuôn mặt của cô ấy hoặc phần thân mà không có bất kỳ hiệu ứng, cảnh cắt, chuyển cảnh hoặc thay đổi ánh sáng nào. 
Video có độ phân giải 4K ở tốc độ 60 khung hình/giây, với các chi tiết siêu chân thực và không có nhạc nền, không có âm thanh nào khác ngoài lời thoại của nhân vật. Duy trì sự nhất quán về hình ảnh 100% của nhân vật, trang phục, không thay đổi hay làm biến dạng sản phẩm, bối cảnh giữ nguyên và tuyệt đối không rời khỏi sản phẩm trong suốt 8 giây. Pure raw footage, Clean plate.
Tuyệt đối không xuất hiện nội dung không phù hợp: văn bản, hình mờ, nút bấm, biểu tượng, giỏ hàng, lớp phủ đồ họa, biểu tượng cảm xúc, nút đăng ký...
Nhân vật ${gender} ${voice} nói giọng Hà Nội - Miền Bắc - Việt Nam một cách tự nhiên với giọng hát nhép hoàn hảo theo lời thoại ${voice}:\n`;

    return results.map((r: any) => ({
      id: r.id,
      script: { 
        v1: (r.v1 || '').trim(), 
        v2: (r.v2 || '').trim(), 
        v3: (r.v3 || '').trim() 
      }
    }));
  }).catch((error) => {
    console.error("Bulk script error:", error);
    return [];
  });
};

export const generateShopee8sImage = async (
  imageParts: any[], 
  productName: string, 
  scriptPart: string, 
  charDesc: string,
  facePart: any | null,
  outfitPart: any | null = null,
  isFollowUp: boolean = false,
  imageStyle: 'Realistic' | '3D' = 'Realistic',
  gender: string = 'Nữ',
  language: string = 'vi',
  visualFormat: string = ''
): Promise<string> => {
  const ai = getAiClient('image');
  const is3D = imageStyle === '3D';
  const { persona, context } = getPersonaContext(language);
  
  let faceFidelityRule = facePart 
    ? `IDENTITY MANDATE: You MUST use the EXACT facial features, hair, and look from the provided FACE_REFERENCE image. 1:1 match. Ensure the character has a bright smile showing teeth and is looking directly at the camera.
       CRITICAL: DO NOT use the face of any person found in the product images. ONLY use the FACE_REFERENCE for the character's head.`
    : `SUBJECT: Adult ${persona}. Gender: ${gender}. ${charDesc}. Ensure the character has a bright smile showing teeth and is looking directly at the camera.`;

  if (visualFormat === 'Có xuất hiện tay (Chỉ bàn tay)') {
    faceFidelityRule = `VISUAL FORMAT: ONLY SHOW HANDS. The character's face and body must NOT be visible. Focus entirely on the hands interacting with or introducing the product. Close-up shot of hands. 
      HAND RULES: 
      - DO NOT point with fingers. 
      - Use the entire open hand, palms down gently as if introducing the space/product. 
      - Show bare arms (no sleeves visible).`;
  }

  const outfitRule = outfitPart
    ? `OUTFIT MANDATE: The character MUST wear the EXACT outfit shown in the OUTFIT_REFERENCE image. 
       Maintain 100% consistency in colors, patterns, and style of the clothing.`
    : "";

  const baseStyle = is3D 
    ? "High-quality 3D Animation Pixar/Disney style, vibrant colors, expressive 3D character design, polished CGI, masterpiece."
    : "Photorealistic high-end commercial RAW PHOTO, 8k resolution, cinematic lighting, authentic skin textures.";

  const visualRules = `
    CRITICAL VISUAL RULES (STRICT NO-TEXT POLICY):
    1. ABSOLUTELY NO TEXT, NO LETTERS, NO NUMBERS, NO CHARACTERS.
    2. The background must be CLEAN and FREE of signage, posters, labels, or written words.
    3. If the context implies a sign, leave it BLANK or Abstract.
    4. NO UI elements, NO speech bubbles, NO watermarks, NO subtitles.
    5. The image must be purely visual storytelling.
    6. ABSOLUTELY NO ICONS, NO GRAPHICS, NO EMOJIS, NO VISUAL EFFECTS, NO OVERLAYS.
    7. Do NOT simulate TikTok UI or video editing effects. It must look like a RAW PHOTO.
    8. If the context refers to a screen, display a random image that does not contain any logos.
    9. Absolutely do not divide the photo into multiple frames.
    10. Maintain consistent product size across all scenes.
    
    CRITICAL RESTRICTIONS & RULES: 
    1. NO CHILDREN, NO KIDS, NO BABIES. The subject must be an adult.
    2. ${is3D ? "Must look like high-quality 3D CGI." : "Must look like a real photo."}
    
    STRICT PRODUCT FIDELITY (MANDATORY - TUYỆT ĐỐI):
       - The product "${productName}" MUST MATCH the input reference image 1:1.
       - PRESERVE PATTERNS & TEXTURES: Any pattern (họa tiết), logo, or design on the product surface must be preserved.
       - PRESERVE DIMENSIONS: Do not resize or distort the product logic.
       - DO NOT change shape, proportions, or physical parts.
       - LOCK the product appearance exactly to the original photo provided.
       - If it's adult fashion, it must be worn, and the reference image must be 100% identical to the sample product.
       - If it's children's fashion, it must still be held in the hand.
  `;

  const consistencyRule = isFollowUp 
    ? "CRITICAL: Maintain ABSOLUTE consistency in character appearance, outfit, and background environment as the previous scene."
    : "Establish a clear character appearance and background setting.";

  const prompt = `
    STYLE: ${baseStyle} 
    RATIO: 9:16 aspect ratio.
    ${faceFidelityRule}
    ${outfitRule}
    ${visualRules}
    ${consistencyRule}
    SCENE: Action/Scenario: ${scriptPart}. Additional Character Note: ${charDesc}.
  `;
  
  const contents: any[] = [{ text: prompt }];
  const isHandsOnly = visualFormat === 'Có xuất hiện tay (Chỉ bàn tay)';
  if (facePart && !isHandsOnly) {
    contents.push({ text: "FACE_REFERENCE:" });
    contents.push({ inlineData: facePart });
  }
  if (outfitPart && !isHandsOnly) {
    contents.push({ text: "OUTFIT_REFERENCE:" });
    contents.push({ inlineData: outfitPart });
  }
  if (imageParts.length > 0) {
    contents.push({ text: "PRODUCT_REFERENCE:" });
    contents.push({ inlineData: imageParts[0] });
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: { parts: contents },
      config: { imageConfig: { aspectRatio: "9:16" } }
    });
    
    const imgPart = response.candidates?.[0]?.content?.parts.find(p => p.inlineData);
    return imgPart ? `data:image/png;base64,${imgPart.inlineData.data}` : "";
  } catch (error) { throw error; }
};

export const generateShopee8sImagePrompt = async (
  productName: string,
  scriptPart: string,
  imageStyle: 'Realistic' | '3D' = 'Realistic',
  gender: string,
  voice: string,
  backgroundNote: string = "",
  visualNote: string = "",
  userCustomPrompt: string | undefined = "",
  poseLabel: string = "",
  isNoProductRequested: boolean = false,
  language: string = 'vi',
  visualFormat: string = ''
): Promise<string> => {
  const is3D = imageStyle === '3D';
  const targetLang = getLanguageLabel(language);
  const { persona, context } = getPersonaContext(language);
  const baseStyle = is3D ? "Phong cách Hoạt hình 3D Pixar/Disney chất lượng cao, CGI tinh xảo, màu sắc rực rỡ" : "Ảnh chụp RAW PHOTO chân thực, 8k, ánh sáng tự nhiên mang tính điện ảnh";

  let subjectDescription = `${persona} adult ${gender}. Detailed description of appearance and outfit suitable for short review videos. The character must have a bright smile showing teeth and look directly at the camera.`;
  let visualComposition = visualNote;

  if (visualFormat === 'Có xuất hiện tay (Chỉ bàn tay)') {
    subjectDescription = `Only the character's hands are visible. The face and body are completely out of frame. Focus on the hands interacting with or introducing the product. 
      HAND RULES: 
      - DO NOT point with fingers. 
      - Use the entire open hand, palms down gently as if introducing the space/product. 
      - Show bare arms (no sleeves visible).`;
    visualComposition = `Close-up shot focusing on hands. ${visualNote}`;
  }

  const productInteractionRule = isNoProductRequested
    ? `ABSOLUTELY NO appearance of the product "${productName}". Character performs actions according to the script "${scriptPart}".`
    : `Extremely detailed description of how the character holds/uses "${productName}", matching the script "${scriptPart}". The product must maintain realistic size and be fixed relative to the character.`;

  const instructionText = `
    Mission: Write an extremely detailed Prompt in English to create high-quality (8k) AI images for SHOPEE 8S videos.
    
    CRITICAL VISUAL RULES:
    1. ABSOLUTELY NO TEXT, NO LETTERS, NO NUMBERS, NO CHARACTERS.
    2. NO UI elements, NO speech bubbles, NO watermarks, NO subtitles, NO EMOJI.
    3. FRAMING: Character occupies 3/4 of the vertical frame.
    
    PROMPT STRUCTURE:
    - [Style & Lighting]: ${baseStyle}.
    - [Subject Description]: ${subjectDescription}
    - [Subject Interaction/Action]: ${poseLabel ? `Pose: "${poseLabel}". ` : ""}${productInteractionRule}
    - [Environment]: Background closely follows "${backgroundNote || context || 'studio or natural setting'}".
    - [Visual Rules]: ${visualComposition ? `VISUAL COMPOSITION: ${visualComposition}.` : ""}
    
    OUTPUT REQUIREMENT:
    - Return ONLY a single English paragraph describing the entire scene, character, outfit, action, and background in extreme detail.
    - NO titles, NO explanations, NO line breaks.
    - Smoothly combine the above requirements into a complete, detailed, and vivid prompt.
    ${userCustomPrompt ? `- MAXIMUM PRIORITY FOR ACTION/LAYOUT DESCRIPTION ACCORDING TO THIS NOTE: "${userCustomPrompt}"` : ""}
  `;

  return callWithAiFallback(async (ai) => {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: { parts: [{ text: instructionText }] }
    });
    return response.text?.trim().replace(/\n/g, ' ') || "";
  }).catch((error: any) => {
    console.error("Lỗi tạo prompt ảnh Shopee 8s:", error);
    return "Lỗi tạo prompt ảnh.";
  });
};

export const generateShopee8sVeoPrompt = async (
  productName: string, 
  scriptText: string, 
  gender: string, 
  voice: string,
  productImageBase64?: string,
  generatedImageBase64?: string,
  isNoProductRequested: boolean = false,
  imageStyle: 'Realistic' | '3D' = 'Realistic',
  language: string = 'vi',
  visualFormat: string = ''
): Promise<string> => {
  const is3D = imageStyle === '3D';
  const targetLang = getLanguageLabel(language);
  const { persona, context } = getPersonaContext(language);
  const voiceDetail = getVoiceDetailedInstruction(voice);
  const voiceGender = gender === 'Nữ' ? 'Nữ' : 'Nam';
  
  const isHandsOnly = visualFormat === 'Có xuất hiện tay (Chỉ bàn tay)';


  const instructionPrompt = `
  Nhiệm vụ: Viết một lời nhắc (Prompt) cực kỳ chi tiết bằng tiếng Anh để tạo video AI (VEO-3) dài 8 giây cho video Shopee Affiliate.
  
  QUY TẮC PHONG CÁCH VIDEO (BẮT BUỘC): 
  - Video thực tế phong cách KOC Review dài đúng 8 giây với chuyển động của nhân vật trôi chảy và hấp dẫn, điển hình của một người sáng tạo mạng xã hội chuyên nghiệp. 
  - Camera jump cut ngẫu nhiên mượt màng mỗi 2-3s vào khuôn mặt của cô ấy hoặc phần thân mà không có bất kỳ hiệu ứng, cảnh cắt, chuyển cảnh hoặc thay đổi ánh sáng nào. 
  - Video có độ phân giải 4K ở tốc độ 60 khung hình/giây, với các chi tiết siêu chân thực (ultra-realistic) và không có nhạc nền, không có âm thanh nào khác ngoài lời thoại của nhân vật. 
  - Duy trì sự nhất quán về hình ảnh 100% của nhân vật, trang phục từ ảnh đính kèm. 
  - PHẦN MÔ TẢ HÀNH ĐỘNG: Tập trung mô tả biểu cảm khuôn mặt sống động, nụ cười rạng rỡ và cử động đôi môi khớp hoàn hảo với lời thoại. Mô tả các chuyển động tự nhiên của cơ thể và tay khi nhân vật đang giao tiếp một cách cuốn hút như một KOC chuyên nghiệp. TUYỆT ĐỐI KHÔNG mô tả hay nhắc đến sản phẩm/vật phẩm nhân vật đang cầm.
  - Pure raw footage, Clean plate. Tuyệt đối không xuất hiện văn bản, chữ cái, logo, biểu tượng, watermark hay bất kỳ yếu tố đồ họa nào.
  - Tuyệt đối không thay đổi bối cảnh, không thay đổi các vật thể xuất hiện trong ảnh ảnh tham chiếu trong suốt 8s.

  CẤU TRÚC LỜI NHẮC:
  PHẦN 1: BỐI CẢNH & ÁNH SÁNG. Không gian đồng nhất với bối cảnh ảnh tham chiếu (${context}).
  PHẦN 2: LỜI THOẠI & BIỂU CẢM: 
  - GIỚI TÍNH: ${voiceGender}.
  - NHÃN GIỌNG NÓI: "${voice}".
  - ĐẶC ĐIỂM CHI TIẾT (VÙNG MIỀN & ĐỘ TUỔI): "${voiceDetail}".
  - NỘI DUNG LỜI THOẠI: "${scriptText}"
  - Yêu cầu: Nhân vật nói một cách tự nhiên với giọng hát nhép (Lip-sync) hoàn hảo theo ngữ điệu. Biểu cảm khuôn mặt cực kỳ tự nhiên.

  YÊU CẦU ĐẦU RA (TIẾNG ANH): Trả về một đoạn văn bản Tiếng Anh duy nhất mô tả chi tiết toàn bộ các yêu cầu trên. Không tiêu đề, không xuống dòng.`;

  const contents: any[] = [{ text: instructionPrompt }];
  if (productImageBase64) {
    contents.push({ inlineData: { mimeType: 'image/png', data: productImageBase64.split(',')[1] || productImageBase64 } });
  }
  if (generatedImageBase64) {
    contents.push({ inlineData: { mimeType: 'image/png', data: generatedImageBase64.split(',')[1] || generatedImageBase64 } });
  }

  return callWithAiFallback(async (ai) => {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: { parts: contents }
    });
    return response.text?.trim() || "";
  }).catch((error) => {
    console.error("Lỗi tạo lời nhắc video Shopee 8s:", error);
    return "Lỗi khi tạo lời nhắc video.";
  });
};
