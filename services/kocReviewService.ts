
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import { ScriptParts, ScriptPartKey } from "../types";
import { getAiClient, callWithAiFallback } from "./keyService";
import { getScriptLengthInstruction, getPersonaContext, getLanguageLabel } from "../utils/languageUtils";

// Helper xử lý lỗi 429 Quota Exceeded với retry
const callWithRetry = async (fn: () => Promise<any>, retries = 2, delay = 4000) => {
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (e: any) {
      if (e.message?.includes("429") && i < retries) {
        console.warn(`Quota exceeded, retrying in ${delay}ms...`);
        await new Promise(r => setTimeout(r, delay));
        continue;
      }
      throw e;
    }
  }
};

/**
 * Làm sạch phản hồi JSON từ mô hình AI bằng cách loại bỏ các thẻ markdown.
 */
const cleanJsonResponse = (text: string) => {
  return text.replace(/```json|```/g, "").trim();
};

/**
 * Chuyển đổi File sang định dạng mà mô hình Generative AI có thể hiểu được.
 */
export const fileToGenerativePart = async (file: File) => {
  return new Promise<{ mimeType: string, data: string }>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve({ mimeType: file.type, data: (reader.result as string).split(',')[1] });
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

/**
 * Xử lý ảnh trang phục: Xóa nhân vật và bối cảnh, trả về ảnh trang phục trên nền trắng.
 */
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
    const response = await callWithRetry(() => ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: { parts: [{ text: prompt }, { inlineData: outfitPart }] }
    }));
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData?.data) return `data:image/png;base64,${part.inlineData.data}`;
    }
    throw new Error("Thất bại");
  } catch (error) { 
    console.error("Lỗi trích xuất ảnh trang phục:", error);
    throw error; 
  }
};

const FORBIDDEN_TERMS = `
  Facebook, Shopee, Lazada, Tiki, Zalo, QR, Chuyển khoản, Fanpage, Địa Chỉ, Số điện thoại, Có 1 không 2, giỏ hàng,
  Em đang có, Xem này, Mã giảm sâu, Voucher, Tiktok, dành riêng, ưu đãi, dành riêng, quà tặng, duy nhất, tri ân, nhé, nha, thế chứ.
`;

/**
 * Lấy hướng dẫn chi tiết về giọng đọc dựa trên nhãn lựa chọn.
 */
const getVoiceDetailedInstruction = (voiceLabel: string) => {
  const mapping: Record<string, string> = {
    "Giọng Bắc 20-40 tuổi": "20-40 tuổi, giọng miền Bắc, năng động, vui vẻ, từ tốn, chậm dãi. Dùng từ: nhé, ạ, thế, chứ. Không dùng: nha, nè, thiệt, hông.",
    "Giọng Nam 20-40 tuổi": "20-40 tuổi, giọng miền Nam, năng động, vui vẻ, từ tốn, chậm dãi. Dùng từ: nha, nè, thiệt, hông. Không dùng: nhé, ạ, thế.",
    "Giọng Bắc 50-60 tuổi": "50-60 tuổi, giọng miền Bắc, giọng trầm, vang, ổn định, uy quyền, đáng tin cậy, hào hứng. Dùng từ: nhé, ạ, thế, chứ.",
    "Giọng Nam 50-60 tuổi": "50-60 tuổi, giọng miền Nam, giọng trầm, vang, ổn định, uy quyền, đáng tin cậy, hào hứng. Dùng từ: nha, nè, thiệt, hông.",
    "Giọng Bắc 60-80 tuổi": "60-80 tuổi, giọng miền Bắc, khàn, hào sảng, chân chất, thực tế. Dùng từ: nhé, ạ, thế, chứ.",
    "Giọng Nam 60-80 tuổi": "60-80 tuổi, giọng miền Nam, khàn, hào sảng, chân chất, thực tế. Dùng từ: nha, nè, thiệt, hông."
  };
  return mapping[voiceLabel] || voiceLabel;
};

/**
 * Tạo kịch bản TikTok với NGUYÊN TẮC CỘNG ĐỒNG nghiêm ngặt.
 */
export const generateKocScript = async (
  imageParts: any[], productName: string, keyword: string, scriptTone: string,
  productSize: string, scriptNote: string, scriptLayout: string, gender: string, voice: string,
  addressing: string,
  sceneCount: number,
  targetAudience: string = "",
  language: string = "vi"
): Promise<ScriptParts> => {
  const voiceDetail = getVoiceDetailedInstruction(voice);

  const targetLang = getLanguageLabel(language);
  const lengthInstruction = getScriptLengthInstruction(language);

  let layoutInstructionPhrase = "";
  if (scriptLayout) {
    const isStepByStep = scriptLayout.includes("+");
    const isSpecialHookLayout = scriptLayout.includes("Khớp nối bối cảnh/giải thích đơn giản") || 
                                scriptLayout.includes("cực đoan hóa") || 
                                scriptLayout.includes("khớp nối bối cảnh + đảm bảo + CTA");
    
    if (scriptLayout === "Gợi mở tình huống, giới thiệu sản phẩm + khớp nối bối cảnh + đảm bảo + CTA" || scriptLayout.includes("đảm bảo + CTA")) {
      layoutInstructionPhrase = `
      CẤU TRÚC KỊCH BẢN 4 PHẦN CHÍNH (BẮT BUỘC):
      1. Gợi mở tình huống (BẮT BUỘC THỂ HIỆN BẰNG THƠ LỤC BÁT VIỆT NAM CÓ VẦN ĐIỆU CỰC KỲ KHỚP VỚI CÁC QUY TẮC DƯỚI ĐÂY):
         Bạn phải tự sáng tác 2 đến 4 câu thơ Lục Bát mới hoàn toàn nói về cuộc sống, thời tiết, cảm xúc hay tình huống dỏm dáng, sau đó chuyển dắt một cách mượt mà sang sản phẩm "${productName}".
         VD: "Mưa rơi thì mặc mưa rơi, sơ hở một chút là thôi mất liền. Ban ngày thì cứ bình yên, ban đêm xem lại mới phiền đó nha. Nay em lên cho các bác con ${productName}..."

         QUY TẮC LUẬT THƠ LỤC BÁT TRUYỀN THỐNG (BẮT BUỘC TUÂN THỦ TUYỆT ĐỐI):
         - Luật gieo vần: 
           + Vần chân: Chữ thứ 6 của câu lục (6 tiếng) PHẢI vần với chữ thứ 6 của câu bát (8 tiếng).
           + Vần lưng: Chữ thứ 8 của câu bát (8 tiếng) PHẢI vần tiếp với chữ thứ 6 của câu lục tiếp theo.
         - Quy luật Bằng – Trắc (sự phối hợp thanh điệu):
           + Câu lục (6 tiếng): Chữ thứ 2 phải là thanh Bằng (không dấu hoặc dấu huyền), chữ thứ 4 phải là thanh Trắc (sắc, huyền, hỏi, ngã, nặng), chữ thứ 6 phải là thanh Bằng.
           + Câu bát (8 tiếng): Chữ thứ 2 phải là thanh Bằng, chữ thứ 4 phải là thanh Trắc, chữ thứ 6 phải là thanh Bằng, chữ thứ 8 phải là thanh Bằng.
         - Cách ngắt nhịp:
           + Câu lục: Ngắt nhịp chẵn 2/4 hoặc 3/3 nhằm tạo sự cân đối, êm ái khi đọc.
           + Câu bát: Ngắt nhịp 4/4 hoặc 2/4/2 dễ đọc, rành mạch.

      2. Khớp nối bối cảnh:
         Lồng ghép sản phẩm "${productName}" vào các trải nghiệm thực tế đời sống để thuyết phục người nghe về công năng cụ thể.

      3. Đảm bảo (Uy tín, bảo hành, cam kết chất lượng).
      
      4. CTA (Kêu gọi hành động mua ngay).`;
    } else if (isSpecialHookLayout) {
      layoutInstructionPhrase = `Bố cục (Layout): "Gợi mở tình huống, giới thiệu sản phẩm + cực đoan hóa + cụ thể cảm giác + khớp nối bối cảnh + CTA".`;
    } else if (isStepByStep) {
      layoutInstructionPhrase = `Bố cục (Layout) kịch bản bắt buộc phải tuân theo chính xác trình tự: "${scriptLayout}".
      Hãy thiết kế kịch bản gồm ${sceneCount} cảnh kịch bản tương xứng và chuyển tiếp mượt mà theo đúng trình tự các khối nội dung của bố cục đã quy định.`;
    } else {
      // It is a Hook sentence
      layoutInstructionPhrase = `BỐ CỤC/HOOK ĐẶC BIỆT: Bắt đầu kịch bản bằng câu Hook chính xác được người dùng lựa chọn.
      Cảnh đầu tiên (v1/Phần 1) BẮT BUỘC phải bắt đầu bằng việc đọc to, rõ ràng câu Hook dưới đây (bạn phải thay thế các phần trong dấu ngoặc vuông như [sản phẩm], [đồ cũ], [đặc điểm], [vấn đề], [lợi ích], [dòng sản phẩm] ... bằng thông tin sản phẩm "${productName}" một cách tự nhiên):
      "Câu Hook gốc: ${scriptLayout}"
      Yêu cầu cực kỳ nghiêm ngặt: Hãy giữ nguyên toàn bộ cấu trúc câu Hook gốc này trong câu thoại đầu tiên của v1, thay thế các biến thích hợp, cấm viết một câu hoàn toàn khác.`;
    }
  } else {
    layoutInstructionPhrase = `Bố cục (Layout): Tự do, sáng tạo kịch bản tự nhiên nhất dựa trên thông tin sản phẩm.`;
  }

  const prompt = `
    Trong vai 1 Creator chuyên tạo video viral hãy tạo kịch bản bán hàng cho "${productName}". USP: "${keyword}". ${layoutInstructionPhrase} 
    ĐỐI TƯỢNG KHÁCH HÀNG MỤC TIÊU: "${targetAudience || 'Mọi người'}". Hãy viết văn phong phù hợp với tệp khách hàng này.
    NHÂN VẬT: Giới tính ${gender}, Đặc điểm giọng nói: ${voiceDetail}.
    NGÔN NGỮ: ${targetLang} (100% chính xác ngữ pháp và chính tả).
    
    YÊU CẦU: Đúng ${sceneCount} phần (v1..v${sceneCount}). KHÔNG nhắc bối cảnh/địa điểm.
    
    !!! QUY TẮC VĂN PHONG VÀ NGÔN NGỮ BẮT BUỘC !!!
    - Sử dụng văn phong chuyên nghiệp, ngắn gọn, súc tích, đi thẳng vào vấn đề, TUYỆT ĐỐI KHÔNG dài dòng hay lan man.
    - CẤM TUYỆT ĐỐI chào hỏi ở đầu kịch bản hoặc ở bất kỳ cảnh nào (không sử dụng "xin chào", "hello", "hi các bác", "chào mọi người", v.v.).
    - CẤM TUYỆT ĐỐI viết các hoạt động hay câu nói mang tính chất "test thử", "dùng thử xem", "thử xem thế nào", "để mình test cho xem", "thử nghiệm xem".
    - CẤM TUYỆT ĐỐI sử dụng các từ ngữ mang tính cảm thán hoặc biểu lộ cảm xúc quá đà (như "ôi", "ơ kìa", "chao ôi", "trời ơi", "tiếc quá", "ồ", "wow", v.v.).
    
    !!! QUY TẮC ĐỘ CÀ GIẢI NGHIÊM NGẶT !!!:
    ${lengthInstruction}
    - Phần CTA điều hướng khách hàng mua hàng.
    - Văn phong phải cực kỳ khớp với mô tả giọng nói: ${voiceDetail}.
    
    QUY TẮC XƯNG HÔ (BẮT BUỘC): Sử dụng cặp xưng hô "${addressing}" (Người nói - Người nghe). 
    Toàn bộ kịch bản phải tuân thủ đúng cặp xưng hô này một cách tự nhiên và xuyên suốt.
    
    !!! CẢNH BÁO VI PHẠM CỘNG ĐỒNG - TUYỆT ĐỐI KHÔNG SỬ DỤNG CÁC TỪ SAU !!!:
    ${FORBIDDEN_TERMS}
  `;

  const properties: Record<string, any> = {};
  const required: string[] = [];
  for (let i = 1; i <= sceneCount; i++) {
    const key = `v${i}`;
    properties[key] = { type: "string" };
    required.push(key);
  }

  const ai = getAiClient('text');
  try {
    const response = await callWithRetry(() => ai.models.generateContent({
      model: "gemini-2.0-flash",
      contents: { parts: [{ text: prompt }, ...imageParts.map(p => ({ inlineData: p }))] },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties,
          required
        }
      }
    }));
    return JSON.parse(response.candidates?.[0]?.content?.parts?.[0]?.text || "{}");
  } catch (error) {
    console.error("Lỗi tạo kịch bản:", error);
    throw error;
  }
};

/**
 * Tạo lại một phần kịch bản cụ thể (v1, v2...)
 */
export const regenerateKocScriptPart = async (
  productParts: any[],
  productName: string,
  keyword: string,
  key: string,
  currentPartContent: string,
  fullScript: ScriptParts,
  gender: string,
  voice: string,
  addressing: string,
  scriptLayout: string,
  targetAudience: string,
  language: string = 'vi'
): Promise<string> => {
  const targetLang = getLanguageLabel(language);
  const lengthInstruction = getScriptLengthInstruction(language);
  const voiceDetail = getVoiceDetailedInstruction(voice);

  let layoutInstructionPhrase = "";
  if (scriptLayout) {
    const isStepByStep = scriptLayout.includes("+");
    const isSpecialHookLayout = scriptLayout.includes("Khớp nối bối cảnh/giải thích đơn giản") || 
                                scriptLayout.includes("cực đoan hóa") || 
                                scriptLayout.includes("khớp nối bối cảnh + đảm bảo + CTA");
    
    if (scriptLayout === "Gợi mở tình huống, giới thiệu sản phẩm + khớp nối bối cảnh + đảm bảo + CTA" || scriptLayout.includes("đảm bảo + CTA")) {
      layoutInstructionPhrase = `
      SPECIAL LAYOUT RULE: 
      - Scene 1 (Hook) - Gợi mở tình huống: MUST start with a 2-4 line Vietnamese traditional folk-style Luc Bat poem (Thơ lục bát truyền thống Việt Nam) that is newly crafted, fun and engaging, then smoothly transitions to: "nên là em lên cho các bác một con [sản phẩm]...".
        + DO NOT reuse the forbidden examples: "dù xa xa thật là xa hôm nay gặp mặt...", "Chú rể thì đẹp như si...", "Mưa rơi thì mặc mưa rơi. Sơ hở một chút là thôi mất liền...".
        
        LUẬT THƠ LỤC BÁT BẮT BUỘC:
        1. Luật gieo vần:
           - Vần chân: Chữ thứ 6 của câu lục (6 tiếng) PHẢI vần với chữ thứ 6 của câu bát (8 tiếng).
           - Vần lưng: Chữ thứ 8 của câu bát (8 tiếng) PHẢI vần tiếp với chữ thứ 6 của câu lục tiếp theo.
        2. Quy luật Bằng – Trắc:
           - Câu lục (6 tiếng): Chữ thứ 2 (Bằng), chữ thứ 4 (Trắc), chữ thứ 6 (Bằng).
           - Câu bát (8 tiếng): Chữ thứ 2 (Bằng), chữ thứ 4 (Trắc), chữ thứ 6 (Bằng), chữ thứ 8 (Bằng).
        3. Cách ngắt nhịp:
           - Câu lục: Ngắt nhịp chẵn 2/4 hoặc 3/3 tạo nhịp điệu cân đối, dễ đọc.
           - Câu bát: Ngắt nhịp 4/4 hoặc 2/4/2 rành mạch.
      - Scene 3: Contextual linkage - how to use it in real life.
      - Scene 4 (if any): Guarantee (uy tín/bảo hành) + CTA (mua ngay).
      Hãy thay thế [sản phẩm] bằng "${productName}".`;
    } else if (isSpecialHookLayout) {
      layoutInstructionPhrase = `BỐ CỤC: "Gợi mở tình huống, giới thiệu sản phẩm + cực đoan hóa + cụ thể cảm giác + khớp nối bối cảnh + CTA".
      Nếu bạn đang sửa/viết lại phần đầu tiên (${key} = v1) - Gợi mở tình huống:
      - Bắt buộc phải được mở đầu bằng 1 câu hook dạng thơ/ca dao/tục ngữ/thành ngữ Việt Nam tự sáng tác độc lạ, có vần điệu cực kỳ bắt tai, nhịp điệu hài hước, dỏm dáng và dễ viral kết hợp khéo léo với sản phẩm.
      - CẤM TUYỆT ĐỐI không được sao chép nguyên văn hoặc dùng lại các câu mẫu dưới đây (chỉ học cách gieo vần, sáng tạo ra câu khác tương tự kết hợp thêm ca dao, tục ngữ, thành ngữ dân gian Việt Nam):
          * "dù xa xa thật là xa hôm nay gặp mặt thì hóa ra lại gần, hôm qua trong lúc nợ nần, sểnh ra 1 cái là mất đồ ngay nên là em lên cho các bác 1 con..."
          * "Chú rể thì đẹp như si điều mà cô dâu cũng đẹp như thúy kiều ngày xưa, hôm nay nhân lúc buổi trưa em lên cho các bác 1 con..."
          * "Mưa rơi thì mặc mưa rơi. Sơ hở một chút là thôi mất liền. Ban ngày thì cứ bình yên. Ban đêm coi lại mới phiền đó nha. Em lên cho các bác..."
      - Hãy tự sáng tác 1-2 câu thơ lục bát, song thất lục bát có vần rồi dẫn sang sản phẩm "${productName}".`;
    } else if (isStepByStep) {
      layoutInstructionPhrase = `Bố cục (Layout) tổng thể của kịch bản là chính xác trình tự: "${scriptLayout}".
      Đảm bảo nội dung phần này (${key}) bổ trợ và khớp đúng với khối nội dung tương ứng trong trình tự bố cục chung trên.`;
    } else {
      // It is a Hook sentence
      layoutInstructionPhrase = `BỐ CỤC/HOOK ĐẶC BIỆT: Bắt đầu kịch bản bằng câu Hook chính xác được người dùng lựa chọn.
      Nếu bạn đang sửa/viết lại phần đầu tiên (${key} = v1) - phần Hook mở đầu:
      - Phần v1 này BẮT BUỘC phải được mở đầu bằng việc đọc to, rõ ràng câu Hook dưới đây (bạn phải thay thế các phần trong dấu ngoặc vuông như [sản phẩm], [đồ cũ], [đặc điểm], [vấn đề], [lợi ích], [dòng sản phẩm] ... bằng thông tin sản phẩm "${productName}" một cách tự nhiên):
        "Câu Hook gốc: ${scriptLayout}"
      - Hãy bảo vệ chính xác cấu trúc câu Hook gốc này trong câu thoại đầu tiên của v1, cấm viết một câu hoàn toàn khác.`;
    }
  } else {
    layoutInstructionPhrase = `Cách tiếp cận: Tự do, sáng tạo tự nhiên nhất dựa trên thông tin sản phẩm.`;
  }

  const prompt = `
    Bạn là chuyên gia sáng tạo kịch bản TikTok. Hãy viết lại nội dung cho phần ${key} của kịch bản Review sản phẩm "${productName}".
    
    TỪ KHÓA CHỦ ĐẠO: ${keyword}
    NỘI DUNG HIỆN TẠI CỦA PHẦN NÀY: ${currentPartContent}
    TOÀN BỘ KỊCH BẢN ĐỂ THAM CHIẾU: ${JSON.stringify(fullScript)}
    ${layoutInstructionPhrase}
    ĐỐI TƯỢNG XEM: ${targetAudience}
    NGÔN NGỮ: ${targetLang} (100% chính xác ngữ pháp và chính tả).
    
    YÊU CẦU:
    1. Giữ nguyên phong cách và sự logic với các phần khác.
    2. Độ dài bắt buộc: ${lengthInstruction}
    3. Giới tính: ${gender}, Đặc điểm giọng nói: ${voiceDetail}.
    4. XƯNG HÔ: ${addressing}.
    5. QUY TẮC VĂN PHONG VÀ NGÔN NGỮ (BẮT BUỘC):
       - Sử dụng văn phong chuyên nghiệp, ngắn gọn, súc tích, đi thẳng vào vấn đề, TUYỆT ĐỐI KHÔNG dài dòng hay lan man.
       - CẤM TUYỆT ĐỐI chào hỏi (không dùng "xin chào", "hello", "chào bạn", v.v.).
       - CẤM TUYỆT ĐỐI viết các hoạt động/câu nói mang tính chất "test thử", "dùng thử xem", "thử xem thế nào", "để mình test cho xem", "thử nghiệm xem".
       - CẤM TUYỆT ĐỐI sử dụng các từ cảm thán hoặc bộc lộ cảm xúc dạt dào/kịch tính (như "ôi", "ơ kìa", "chao ôi", "trời ơi", "tiếc quá", "ồ", "wow", v.v.).
  `;

  const ai = getAiClient('text');
  try {
    const response = await callWithRetry(() => ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: { parts: [{ text: prompt }] }
    }));
    return cleanJsonResponse(response.candidates?.[0]?.content?.parts?.[0]?.text || "");
  } catch (e) {
    console.error("Lỗi tạo lại part kịch bản:", e);
    return currentPartContent;
  }
};

/**
 * Tạo kịch bản mô tả hình ảnh tự động từ nội dung kịch bản video.
 */
export const generateKocImagePromptAI = async (
  productName: string,
  scriptPart: string, 
  characterDescription: string, 
  userCustomPrompt: string | undefined, 
  gender: string, 
  voice: string,
  imageStyle: 'Realistic' | '3D' = 'Realistic', 
  backgroundNote: string = "",
  visualNote: string = "",
  poseLabel: string = "",
  imageFormat: string = "",
  shot: string = "",
  productParts: any[] = [],
  facePart: any | null = null,
  outfitPart: any | null = null,
  sceneBgPart: any | null = null,
  hasProductRef: boolean = false,
  aspectRatio: string = "9:16",
  language: string = "vi"
): Promise<string> => {
  const { persona, context } = getPersonaContext(language);
  
  const is3D = imageStyle === '3D';
  const lifestyleStyle = "Cảnh chụp phong cách sống tự nhiên, tình huống sử dụng hàng ngày, ảnh chụp tự nhiên, ánh sáng tự nhiên mềm mại chân thực, môi trường gần gũi.";
  const baseStyle = is3D 
    ? `Phong cách Hoạt hình 3D Pixar/Disney chất lượng cao, mang âm hưởng ${lifestyleStyle}, màu sắc rực rỡ nhưng tự nhiên, nhân vật biểu cảm, kết xuất CGI tinh xảo.`
    : `Ảnh RAW CHÂN THỰC, ${lifestyleStyle}, độ phân giải 8k, kết cấu da chân thực, ánh sáng tự nhiên mang tính điện ảnh nhưng vẫn thực tế.`;

  const skinRealismRule = is3D ? "" : `
    QUY TẮC THỰC TẾ DA QUAN TRỌNG: 
    - Giữ nguyên kết cấu da người chi tiết: thấy rõ lỗ chân lông, các nếp nhăn vi mô tự nhiên và các khuyết điểm thực tế của da.
    - TUYỆT ĐỐI KHÔNG làm mịn quá mức, KHÔNG làm mờ nhân tạo và KHÔNG tạo vẻ ngoài da "nhựa" hoặc giống búp bê.
    - Da phải thể hiện sự tán xạ ánh sáng tự nhiên để đạt độ chân thực tối đa.
  `;

  let identityRule = "";
  let outfitRule = "";
  let formatRule = "";

  if (imageFormat === "no_character") {
    formatRule = `QUY TẮC ĐỊNH DẠNG (BẮT BUỘC): TUYỆT ĐỐI KHÔNG xuất hiện bất kỳ nhân vật, con người, khuôn mặt hay bộ phận cơ thể nào. CHỈ tập trung vào sản phẩm "${productName}".`;
  } else if (imageFormat === "hands_only") {
    formatRule = `QUY TẮC ĐỊNH DẠNG (BẮT BUỘC): CHỈ xuất hiện bàn tay đang tương tác hoặc giới thiệu sản phẩm. TUYỆT ĐỐI KHÔNG xuất hiện khuôn mặt hay toàn bộ cơ thể nhân vật. Chỉ hiển thị một phần cánh tay trần (không lộ tay áo) và bàn tay. QUY TẮC BÀN TAY: KHÔNG dùng ngón tay chỉ trỏ. Dùng CẢ BÀN TAY ÚP XUỐNG (palms facing down) một cách nhẹ nhàng như đang giới thiệu bao quát không gian/sản phẩm.`;
    outfitRule = outfitPart ? `QUY TẮC THAM CHIẾU BÀN TAY: Sử dụng đặc điểm bàn tay (màu da, hình dáng) từ TỆP ĐÍNH KÈM TRANG PHỤC/TAY/CHÂN.` : "";
  } else if (imageFormat === "legs_only") {
    formatRule = `QUY TẮC ĐỊNH DẠNG (BẮT BUỘC): CHỈ hiển thị từ bụng trở xuống (thân dưới), tập trung vào đôi chân đang đi hoặc đứng sử dụng sản phẩm (váy, giày, dép). TUYỆT ĐỐI KHÔNG xuất hiện khuôn mặt hay thân trên.`;
    outfitRule = outfitPart ? `QUY TẮC THAM CHIẾU ĐÔI CHÂN: Sử dụng đặc điểm đôi chân hoặc trang phục thân dưới từ TỆP ĐÍNH KÈM TRANG PHỤC/TAY/CHÂN.` : "";
  } else {
    // with_koc or default
    identityRule = facePart 
      ? `QUY TẮC DANH TÍNH KHUÔM MẶT (BẮT BUỘC): BẠN PHẢI SỬ DỤNG CHÍNH XÁC các đặc điểm khuôn mặt, màu sắc/kiểu tóc, biểu cảm và cấu trúc xương từ hình ảnh TỆP ĐÍNH KÈM KHUÔN MẶT. Khuôn mặt của nhân vật PHẢI lấy 100% chỉ từ TỆP ĐÍNH KÈM KHUÔN MẶT. Nhân vật phải luôn cười tươi lộ răng và nhìn thẳng vào camera (Bright smile showing teeth, looking directly at the camera).`
      : `DANH TÍNH: ${persona} trưởng thành ${gender} khớp với mô tả: "${characterDescription}". Nhân vật phải luôn cười tươi lộ răng và nhìn thẳng vào camera.`;

    outfitRule = outfitPart ? `
      QUY TẮC NHẤT QUÁN TRANG PHỤC (BẮT BUỘC): Nhân vật PHẢI MẶC CHÍNH XÁC CÙNG một loại trang phục được hiển thị trong hình ảnh TỆP ĐÍNH KÈM TRANG PHỤC. GIỮ NGUYÊN 100% màu sắc, hoa văn, kết cấu, chất liệu vải và thiết kế.
    ` : `TRANG PHỤC: Mặc theo phong cách được mô tả: "${characterDescription}".`;
    
    formatRule = `QUY TẮC ĐỊNH DẠNG: Có sự xuất hiện của nhân vật KOC ${gender} tương tác với sản phẩm.`;
  }

  const visualRules = `
    QUY TẮC THỊ GIÁC QUAN TRỌNG:
    1. TUYỆT ĐỐI KHÔNG CÓ VĂN BẢN, CHỮ CÁI, SỐ, KÝ TỰ.
    2. KHÔNG có các yếu diện người dùng (UI), KHÔNG bong bóng thoại, KHÔNG dấu mờ (watermark), KHÔNG phụ đề, KHÔNG EMOJI.
    3. KHUNG HÌNH (FRAMING): Mọi hình ảnh PHẢI là "Medium Shot". ${imageFormat !== "no_character" ? "Nhân vật/Bàn tay phải chiếm tỷ lệ hợp lý trong khung hình đứng." : "Sản phẩm phải là tâm điểm của khung hình."}
    4. TỶ LỆ SẢN PHẨM: Sản phẩm "${productName}" PHẢI duy trì kích thước thực tế. Không bị biến dạng.
  `;

  const backgroundRule = `MÔI TRƯỜNG: Đặt cảnh trong một ${backgroundNote || context || 'bối cảnh phong cách sống hàng ngày'} tự nhiên. Tỷ lệ hình ảnh là ${aspectRatio}. 
    QUY TẮC LÀM SẠCH BỐI CẢNH (QUAN TRỌNG): 
    - Loại bỏ và làm sạch hoàn toàn các đồ đạc lộn xộn, rác hoặc vật dụng không cần thiết trên bàn, sàn nhà, giường, bếp... 
    - Làm đẹp và sắp xếp không gian gọn gàng, thẩm mỹ. 
    - TUYỆT ĐỐI PHẢI GIỮ NGUYÊN 100% hình dáng, cấu trúc các đồ nội thất chính (giường, tủ, bàn ghế lớn). KHÔNG tự ý thay đổi bối cảnh kiến trúc của phòng.
    ${sceneBgPart ? "Sử dụng đặc điểm môi trường, nội thất từ TỆP ĐÍNH KÈM BỐI CẢNH." : ""}
  `;

  const instruction = `
    Nhiệm vụ: Viết một lời nhắc (Prompt) cực kỳ chi tiết bằng Tiếng Việt để tạo hình ảnh AI chất lượng cao (8k) cho sản phẩm "${productName}".
    
    !!! QUY TẮC PHÂN TÍCH THAM CHIẾU (BẮT BUỘC) !!!
    1. TỆP ĐÍNH KÈM KHUÔN MẶT: Quan sát ảnh mẫu để mô tả chính xác đặc điểm khuôn mặt (mắt, mũi, môi), kiểu tóc và biểu cảm của nhân vật ${persona}. (Bỏ qua nếu định dạng là No Character hoặc Hands Only).
    2. TỆP ĐÍNH KÈM TRANG PHỤC/TAY/CHÂN: Mô tả cực kỳ chi tiết trang phục, bàn tay hoặc đôi chân từ ảnh mẫu tùy theo định dạng đã chọn.
    3. TỆP ĐÍNH KÈM SẢN PHẨM: Mô tả cực kỳ chi tiết về "${productName}" (hình dáng, nhãn hiệu, màu sắc, vật liệu, tỷ lệ kích thước sản phẩm) để đảm bảo độ nhận diện 100%.
    4. TỆP ĐÍNH KÈM BỐI CẢNH (nếu có): Quan sát đặc điểm không gian, phong cách nội thất để mô tả bối cảnh nhất quán.

    !!! QUY TẮC AN TOÀN & CẤM KỴ (TUYỆT ĐỐI TUÂN THỦ) !!!
    KHÔNG sử dụng các từ sau trong prompt:
    - Nhóm nhạy cảm: lingerie, underwear, panties, bra, thong, bikini, swimwear, swimsuit, sheer, see-through, transparent, sweaty, sultry, seductive, erotic, curvy, busty, voluptuous, skin tight.
    - Nhóm trẻ em: child, kid, baby, toddler, minor, underage, teen, schoolgirl, school uniform, lolita. (Thay bằng "adult", "${persona} woman", "${persona} man").
    - Nhóm bạo lực/vũ khí: blood, gory, wound, injury, gun, pistol, weapon, bomb, war, shoot (Thay "shoot" bằng "capture" hoặc "photograph").
    - Nhóm gây hiểu lầm: chest (Thay bằng "upper body"), hot (Thay bằng "sunny" hoặc "vibrant"), spicy, bath, bedroom.

    CẤU TRÚC PROMPT (PHẢI BAO GỒM CÁC QUY TẮC NHƯ KHI TẠO ẢNH TRỰC TIẾP):
    - [Style & Lighting]: ${baseStyle} ${skinRealismRule}
    - [Format Rule]: ${formatRule}
    - [Subject Description]: ${imageFormat === 'with_koc' ? `Adult ${persona} ${gender}, mô tả cực kỳ chi tiết mặt và tóc từ TỆP ĐÍNH KÈM KHUÔN MẶT (nếu có) hoặc theo mô tả: "${characterDescription}". Dáng người cân đối chuyên nghiệp. ${identityRule}` : ""}
    - [Outfit Description]: ${imageFormat !== 'no_character' ? `Mô tả cực kỳ chi tiết từ TỆP ĐÍNH KÈM TRANG PHỤC/TAY/CHÂN (nếu có). ${outfitRule}` : ""}
    - [Product Interaction]: Cực kỳ chi tiết cách ${imageFormat === 'no_character' ? 'sản phẩm được trưng bày' : (imageFormat === 'legs_only' ? 'đôi chân đang đi/sử dụng' : 'nhân vật/bàn tay cầm/sử dụng')} "${productName}", phù hợp kịch bản "${scriptPart}" và tư thế "${poseLabel}". Sản phẩm phải duy trì kích thước thực tế.
    - [Environment]: ${backgroundRule}
    - [Visual Rules]: ${visualRules} ${visualNote ? `BỐ CỤC THỊ GIÁC: ${visualNote}.` : ""}
    
    YÊU CẦU ĐẦU RA:
    - Trả về DUY NHẤT một đoạn văn bản Tiếng Việt mô tả cực kỳ chi tiết toàn bộ khung cảnh, nhân vật, trang phục, sản phẩm, hành động và bối cảnh.
    - KHÔNG có tiêu đề, KHÔNG giải thích, KHÔNG xuống dòng.
    - Kết hợp mượt mà các yêu cầu trên thành một đoạn prompt hoàn chỉnh, chi tiết và sống động.
    ${userCustomPrompt ? `- ƯU TIÊN TỐI ĐA MÔ TẢ HÀNH ĐỘNG/TƯƠNG TÁC THEO GHI CHÚ NÀY: "${userCustomPrompt}"` : ""}
  `;

  const contents: any[] = [{ text: instruction }];
  if (facePart) {
    contents.push({ text: "TỆP ĐÍNH KÈM KHUÔN MẶT:" });
    contents.push({ inlineData: facePart });
  }
  if (outfitPart) {
    contents.push({ text: "TỆP ĐÍNH KÈM TRANG PHỤC:" });
    contents.push({ inlineData: outfitPart });
  }
  if (sceneBgPart) {
    contents.push({ text: "TỆP ĐÍNH KÈM BỐI CẢNH:" });
    contents.push({ inlineData: sceneBgPart });
  }
  if (productParts.length > 0) {
    contents.push({ text: "TỆP ĐÍNH KÈM SẢN PHẨM:" });
    productParts.forEach(p => contents.push({ inlineData: p }));
  }
  contents.push({ text: `INPUT DATA:\nScript: "${scriptPart}"\nUser Note: "${characterDescription}"\nVisual Note: "${visualNote}"\nCustom: "${userCustomPrompt || ''}"` });

  return callWithAiFallback(async (ai) => {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: { parts: contents }
    });
    return response.text?.trim() || "";
  }).catch((error: any) => {
    console.error("Lỗi tạo prompt ảnh AI 2:", error);
    return "Error generating safety-compliant detailed prompt.";
  });
};
/**
 * Hàm xây dựng prompt cho model hình ảnh dựa trên các tham số đầu vào. (Concatenated Template)
 */
export const constructKocImagePrompt = (
  productName: string,
  scriptPart: string, 
  characterDescription: string, 
  userCustomPrompt: string | undefined, 
  gender: string, 
  imageStyle: 'Realistic' | '3D' = 'Realistic', 
  backgroundNote: string = "",
  visualNote: string = "",
  poseLabel: string = "",
  imageFormat: string = "",
  shot: string = "",
  hasFaceRef: boolean = false,
  hasOutfitRef: boolean = false,
  hasBgRef: boolean = false,
  aspectRatio: string = "9:16",
  language: string = "vi"
): string => {
  const { persona, context: langContext } = getPersonaContext(language);
  const is3D = imageStyle === '3D';
  
  const lifestyleStyle = "Cảnh chụp phong cách sống tự nhiên, tình huống sử dụng hàng ngày, ảnh chụp tự nhiên, ánh sáng tự nhiên mềm mại chân thực, môi trường gần gũi.";
  
  const baseStyle = is3D 
    ? `Phong cách Hoạt hình 3D Pixar/Disney chất lượng cao, mang âm hưởng ${lifestyleStyle}, màu sắc rực rỡ nhưng tự nhiên, nhân vật biểu cảm, kết xuất CGI tinh xảo.`
    : `Ảnh RAW CHÂN THỰC, ${lifestyleStyle}, độ phân giải 8k, kết cấu da chân thực, ánh sáng tự nhiên mang tính điện ảnh nhưng vẫn thực tế.`;
    
  const skinRealismRule = is3D ? "" : `
    QUY TẮC THỰC TẾ DA QUAN TRỌNG: 
    - Giữ nguyên kết cấu da người chi tiết: thấy rõ lỗ chân lông, các nếp nhăn vi mô tự nhiên và các khuyết điểm thực tế của da.
    - TUYỆT ĐỐI KHÔNG làm mịn quá mức, KHÔNG làm mờ nhân tạo và KHÔNG tạo vẻ ngoài da "nhựa" hoặc giống búp bê.
    - Da phải thể hiện sự tán xạ ánh sáng tự nhiên để đạt độ chân thực tối đa.
  `;

  let identityRule = "";
  let outfitRule = "";
  let formatRule = "";

  if (imageFormat === "no_character") {
    formatRule = `!!! QUY TẮC ĐỊNH DẠNG (BẮT BUỘC) !!!: TUYỆT ĐỐI KHÔNG xuất hiện bất kỳ nhân vật, con người, khuôn mặt hay bộ phận cơ thể nào. CHỈ tập trung vào sản phẩm "${productName}".`;
  } else if (imageFormat === "hands_only") {
    formatRule = `!!! QUY TẮC ĐỊNH DẠNG (BẮT BUỘC) !!!: CHỈ xuất hiện bàn tay đang tương tác hoặc giới thiệu sản phẩm. TUYỆT ĐỐI KHÔNG xuất hiện khuôn mặt hay toàn bộ cơ thể nhân vật. Chỉ hiển thị một phần cánh tay trần (không lộ tay áo) và bàn tay. QUY TẮC BÀN TAY: KHÔNG dùng ngón tay chỉ trỏ. Dùng CẢ BÀN TAY ÚP XUỐNG (palms facing down) một cách nhẹ nhàng như đang giới thiệu bao quát không gian/sản phẩm.`;
    outfitRule = hasOutfitRef ? `!!! QUY TẮC THAM CHIẾU BÀN TAY (QUAN TRỌNG) !!!: Sử dụng đặc điểm bàn tay (màu da, hình dáng) từ hình ảnh THAM CHIẾU TRANG PHỤC/TAY/CHÂN.` : "";
  } else if (imageFormat === "legs_only") {
    formatRule = `!!! QUY TẮC ĐỊNH DẠNG (BẮT BUỘC) !!!: CHỈ hiển thị từ bụng trở xuống (thân dưới), tập trung vào đôi chân đang đi hoặc đứng sử dụng sản phẩm (váy, giày, dép). TUYỆT ĐỐI KHÔNG xuất hiện khuôn mặt hay thân trên.`;
    outfitRule = hasOutfitRef ? `!!! QUY TẮC THAM CHIẾU ĐÔI CHÂN (QUAN TRỌNG) !!!: Sử dụng đặc điểm đôi chân hoặc trang phục thân dưới từ hình ảnh THAM CHIẾU TRANG PHỤC/TAY/CHÂN.` : "";
  } else {
    // with_koc or default
    identityRule = hasFaceRef 
      ? `!!! QUY TẮC DANH TÍNH KHUÔN MẶT TUYỆT ĐỐI (BẮT BUỘC) !!!:
         1. BẠN PHẢI SỬ DỤNG CHÍNH XÁC các đặc điểm khuôn mặt, màu sắc/kiểu tóc, biểu cảm và cấu trúc xương từ hình ảnh THAM CHIẾU KHUÔN MẶT được cung cấp.
         2. HOÀN TOÀN LỜ ĐI VÀ LOẠI BỎ bất kỳ khuôn mặt, đôi mắt hoặc danh tính nào được tìm thấy trong hình ảnh THAM CHIẾU TRANG PHỤC hoặc THAM CHIẾU SẢN PHẨM.
         3. Khuôn mặt của nhân vật PHẢI lấy 100% chỉ từ THAM CHIẾU KHUÔN MẶT.
         4. Khuôn mặt của nhân vật phải luôn nhìn trực tiếp vào máy ảnh và luôn cười tươi hết mức lộ răng (Bright smile showing teeth, looking directly at the camera).`
      : `DANH TÍNH: ${persona} trưởng thành ${gender} khớp với mô tả: "${characterDescription}". Nhân vật phải luôn cười tươi lộ răng và nhìn thẳng vào camera.`;

    outfitRule = hasOutfitRef ? `
      !!! QUY TẮC NHẤT QUÁN TRANG PHỤC TUYỆT ĐỐI (BẮT BUỘC NGHIÊM NGẶT) !!!:
      1. Nhân vật PHẢI MẶC CHÍNH XÁC CÙNG một loại trang phục được hiển thị trong hình ảnh THAM CHIẾU TRANG PHỤC/TAY/CHÂN (hình ảnh được cung cấp trên nền trắng).
      2. GIỮ NGUYÊN 100% màu sắc, hoa văn, kết cấu, chất liệu vải và thiết kế của bộ quần áo cụ thể này.
      3. KHÔNG ĐƯỢC THAY ĐỔI, chỉnh sửa hoặc biến tấu trang phục. Nó phải giống hệt hình ảnh tham chiếu trong mọi cảnh quay.
      4. CHỈ trích xuất quần áo từ tham chiếu này; HOÀN TOÀN LỜ ĐI bất kỳ đặc điểm khuôn mặt hoặc danh tính người nào có thể xuất hiện trong nguồn trang phục gốc nếu nó không được làm sạch hoàn toàn.
      5. Coi trang phục này là ĐỒNG PHỤC VĨNH VIỄN của nhân vật cho toàn bộ bộ sưu tập này.
    ` : `TRANG PHỤC: Mặc theo phong cách được mô tả: "${characterDescription}".`;
    
    formatRule = `QUY TẮC ĐỊNH DẠNG: Có sự xuất hiện của nhân vật KOC ${gender} tương tác với sản phẩm.`;
  }

  const visualRules = `
    QUY TẮC THỊ GIÁC QUAN TRỌNG:
    1. TUYỆT ĐỐI KHÔNG CÓ VĂN BẢN, CHỮ CÁI, SỐ, KÝ TỰ.
    2. KHÔNG có các yếu diện người dùng (UI), KHÔNG bong bóng thoại, KHÔNG dấu mờ (watermark), KHÔNG phụ đề, KHÔNG EMOJI.
    3. Hình ảnh phải trông giống như một ẢNH CHỤP RAW chuyên nghiệp hoặc một bản KẾT ƯỚC chuyên nghiệp.
    
    !!! KHÓA TỶ LỆ VÀ BỐ CỤC (BẮT BUỘC NGHIÊM NGẶT) !!!:
    1. KHUNG HÌNH (FRAMING): Mọi hình ảnh PHẢI là "Medium Shot". ${imageFormat !== "no_character" ? "Nhân vật/Bàn tay phải chiếm tỷ lệ hợp lý trong khung hình đứng." : "Sản phẩm phải là tâm điểm của khung hình."}
    2. TỶ LỆ SẢN PHẨM: Sản phẩm "${productName}" PHẢI duy trì kích thước thực tế.
    3. TÍNH NHẤT QUÁN: Sản phẩm KHÔNG ĐƯỢC to ra hoặc nhỏ đi giữa các cảnh.
    4. KHÔNG BIẾN DẠNG: Sản phẩm là một vật thể rắn, không bị biến dạng. Tỷ lệ hình học của nó phải khớp 1:1 với hình ảnh THAM CHIẾU SẢN PHẨM.
  `;

  const backgroundRule = hasBgRef 
    ? `PHỐI CẢNH MÔI TRƯỜNG (QUAN TRỌNG): 
       1. Sử dụng CHÍNH XÁC cùng một môi trường và các yếu tố bối cảnh từ hình ảnh THAM CHIẾU BỐI CẢNH.
       2. Bối cảnh phải trông giống như cùng một căn phòng/không gian vật lý.
       3. QUY TẮC LÀM SẠCH: Loại bỏ đồ đạc lộn xộn trên bàn, sàn, giường, bếp... Làm đẹp không gian gọn gàng nhưng GIỮ NGUYÊN 100% hình dáng nội thất gốc. TUYỆT ĐỐI KHÔNG tự ý thay đổi nội thất trong tham chiếu.`
    : `MÔI TRƯỜNG: Đặt cảnh trong một ${backgroundNote || langContext || 'bối cảnh phong cách sống hàng ngày'} tự nhiên. 
       QUY TẮC LÀM SẠCH: Đảm bảo không gian sạch sẽ, không lộn xộn trên bàn, sàn, giường, bếp. Gọn gàng và thẩm mỹ.`;

  let shotRule = "";
  if (shot) {
    if (shot === "Góc rộng 0.5") {
      shotRule = "KHUNG HÌNH (SHOT TYPE): Góc rộng 0.5 (Ultrawide 0.5x angle shot), tầm nhìn cực rộng bao quát không gian.";
    } else if (shot === "Góc trung cảnh góc 3/4") {
      shotRule = "KHUNG HÌNH (SHOT TYPE): Góc trung cảnh góc 3/4 (Medium shot, 3/4 angle view).";
    } else if (shot === "Góc cận cảnh") {
      shotRule = "KHUNG HÌNH (SHOT TYPE): Góc cận cảnh (Close-up shot), tập trung chi tiết vào chủ thể.";
    } else {
      shotRule = `KHUNG HÌNH (SHOT TYPE): ${shot}.`;
    }
  }

  const poseInstruction = poseLabel ? `TƯ THẾ (BẮT BUỘC): ${imageFormat === 'no_character' ? 'Sản phẩm được đặt' : (imageFormat === 'legs_only' ? 'Đôi chân đang' : 'Nhân vật/Bàn tay đang')} ${poseLabel}.` : "";

  return `
    ${baseStyle} Tỷ lệ khung hình ${aspectRatio}. 
    ${skinRealismRule}
    ${formatRule}
    ${identityRule}
    ${outfitRule}
    ${backgroundRule}
    ${shotRule}
    ${visualRules}
    ${visualNote ? `BỐ CỤC THỊ GIÁC: ${visualNote}.` : ""}
    ${poseInstruction} 
    BỐI CẢNH CẢNH QUAY: "${scriptPart}". 
    ${userCustomPrompt || ""}
  `.trim();
};

/**
 * Tạo hình ảnh với TUÂN THỦ TUYỆT ĐỐI GHI CHÚ NHÂN VẬT & SẢN PHẨM & TRANG PHỤC.
 */
export const generateKocImage = async (
  referenceImageParts: any[], 
  faceImagePart: any | null, 
  outfitImagePart: any | null,
  outfitDescription: string, 
  productName: string,
  scriptPart: string, 
  characterDescription: string, 
  userCustomPrompt: string | undefined, 
  gender: string, 
  imageStyle: 'Realistic' | '3D' = 'Realistic', 
  backgroundNote: string = "",
  visualNote: string = "",
  poseLabel: string = "",
  backgroundReferencePart: any | null = null,
  imageFormat: string = "",
  shot: string = "",
  aspectRatio: string = "9:16",
  language: string = "vi"
): Promise<string> => {
  const ai = getAiClient('image');
  
  const prompt = constructKocImagePrompt(
    productName,
    scriptPart,
    characterDescription,
    userCustomPrompt,
    gender,
    imageStyle,
    backgroundNote,
    visualNote,
    poseLabel,
    imageFormat,
    shot,
    !!faceImagePart,
    !!outfitImagePart,
    !!backgroundReferencePart,
    aspectRatio,
    language
  );
  
  const contents: any[] = [{ text: prompt }];
  if (faceImagePart && imageFormat !== 'no_character' && imageFormat !== 'hands_only') {
    contents.push({ inlineData: faceImagePart });
  }
  if (outfitImagePart && imageFormat !== 'no_character' && imageFormat !== 'hands_only') {
    contents.push({ inlineData: outfitImagePart });
  }
  if (backgroundReferencePart) contents.push({ inlineData: backgroundReferencePart });
  
  const noProductKeywords = ["không có sản phẩm", "xóa sản phẩm", "không xuất hiện sản phẩm", "bỏ sản phẩm", "không thấy sản phẩm", "no product", "remove product", "without product"];
  const isNoProductRequested = userCustomPrompt && noProductKeywords.some(kw => userCustomPrompt.toLowerCase().includes(kw));

  if (!isNoProductRequested) {
    referenceImageParts.forEach(part => contents.push({ inlineData: part }));
  }

  try {
    const response = await callWithRetry(() => ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: { parts: contents },
      config: { imageConfig: { aspectRatio: aspectRatio as any } }
    }));
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData?.data) return `data:image/png;base64,${part.inlineData.data}`;
    }
    throw new Error("Thất bại");
  } catch (error) { throw error; }
};

/**
 * Tạo lời nhắc video cho mô hình VEO-3 dựa trên kịch bản và bối cảnh thị giác.
 */
export const generateKocVeoPrompt = async (
  productName: string, 
  scriptText: string, 
  gender: string, 
  voice: string,
  productImageData?: string,
  generatedImageBase64?: string,
  isNoProductRequested: boolean = false,
  imageStyle: 'Realistic' | '3D' = 'Realistic',
  imageFormat: string = "",
  language: string = "vi"
): Promise<string> => {
  const is3D = imageStyle === '3D';
  const voiceDetail = getVoiceDetailedInstruction(voice);
  const voiceGender = gender === 'Nữ' ? 'Nữ' : 'Nam';
  const { persona, context } = getPersonaContext(language);

  let formatRule = "";
  if (imageFormat === "no_character") {
    formatRule = `!!! QUY TẮC ĐỊNH DẠNG (BẮT BUỘC) !!!: TUYỆT ĐỐI KHÔNG xuất hiện bất kỳ nhân vật, con người, khuôn mặt hay bộ phận cơ thể nào. CHỈ tập trung vào sản phẩm "${productName}".`;
  } else if (imageFormat === "hands_only") {
    formatRule = `!!! QUY TẮC ĐỊNH DẠNG (BẮT BUỘC) !!!: CHỈ xuất hiện bàn tay đang tương tác hoặc giới thiệu sản phẩm. TUYỆT ĐỐI KHÔNG xuất hiện khuôn mặt hay toàn bộ cơ thể nhân vật. Chỉ hiển thị một phần cánh tay trần (không lộ tay áo) và bàn tay. QUY TẮC BÀN TAY: KHÔNG dùng ngón tay chỉ trỏ. Dùng CẢ BÀN TAY ÚP XUỐNG (palms facing down) một cách nhẹ nhàng như đang giới thiệu bao quát không gian/sản phẩm.`;
  } else if (imageFormat === "legs_only") {
    formatRule = `!!! QUY TẮC ĐỊNH DẠNG (BẮT BUỘC) !!!: CHỈ hiển thị từ bụng trở xuống (thân dưới), tập trung vào đôi chân đang đi hoặc đứng sử dụng sản phẩm (váy, giày, dép). TUYỆT ĐỐI KHÔNG xuất hiện khuôn mặt hay thân trên.`;
  } else {
    formatRule = `!!! QUY TẮC ĐỊNH DẠNG !!!: Có sự xuất hiện của nhân vật KOC ${gender} tương tác với sản phẩm. Duy trì sự nhất quán 100% về khuôn mặt, tóc và TRANG PHỤC với các hình ảnh tham chiếu được cung cấp.`;
  }
  
  const productInteractionRule = isNoProductRequested
    ? `PHẦN 2: HÀNH ĐỘNG & TƯƠNG TÁC (QUAN TRỌNG):
      - TUYỆT ĐỐI KHÔNG xuất hiện sản phẩm "${productName}".
      - Cách nhân vật di chuyển, nói chuyện và tương tác phù hợp với kịch bản: "${scriptText}".`
    : `PHẦN 2: HÀNH ĐỘNG & TƯƠNG TÁC (QUAN TRỌNG):
      - ${imageFormat === 'no_character' ? 'Sản phẩm' : (imageFormat === 'legs_only' ? 'Đôi chân' : 'Nhân vật/Bàn tay')} đang tương tác với sản phẩm "${productName}".
      - Cách di chuyển và tương tác phù hợp với kịch bản: "${scriptText}".
      - [SẢN PHẨM PHẢI GIỐNG ẢNH THAM CHIẾU 100%, KHÔNG BIẾN DẠNG]`

  const instructionPrompt = `
  Nhiệm vụ: Viết một lời nhắc (Prompt) chi tiết để tạo video AI (VEO-3) dài 8 giây cho video KOC Review.
  PHONG CÁCH VIDEO: ${is3D ? "Hoạt hình 3D / Phong cách CGI" : "Ảnh chụp thực tế / Phong cách đời thực"}.
  ${formatRule}
  ${imageFormat === "no_character" ? "!!! CẤM XUẤT HIỆN CON NGƯỜI !!!: TUYỆT ĐỐI KHÔNG mô tả bất kỳ nhân vật, khuôn mặt hay bộ phận cơ thể nào." : ""}
  ${imageFormat === "hands_only" ? "!!! CHỈ XUẤT HIỆN TAY !!!: TUYỆT ĐỐI KHÔNG mô tả khuôn mặt hay toàn thân." : ""}

!!! CRITICAL RULE: ONE CONTINUOUS SHOT (QUAN TRỌNG: MỘT CÚ MÁY LIỀN MẠCH) !!!
  - Video phải là một cảnh quay liên tục (Single Take).
  - TUYỆT ĐỐI KHÔNG CẮT CẢNH (NO CUTS).
  - TUYỆT ĐỐI KHÔNG CHUYỂN CẢNH (NO SCENE TRANSITIONS).
  - Duy trì 100% sự nhất quán về bối cảnh và trang phục (nếu có nhân vật).

  CẤU TRÚC LỜI NHẮC:
  PHẦN 1: CHỦ THỂ & DIỆN MẠO. ${imageFormat === 'no_character' ? `Tập trung vào sản phẩm "${productName}".` : `Mô tả nhân vật/bàn tay, trang phục và khuôn mặt (nếu có) y hệt ảnh tham chiếu.`}
  ${productInteractionRule}
  PHẦN 3: BỐI CẢNH & ÁNH SÁNG. Không gian đồng nhất với bối cảnh ảnh tham chiếu (${context}).
  PHẦN 4: CHUYỂN ĐỘNG MÁY ẢNH (9:16). Chuyển động chậm (slow motion) vào nhân vật hoặc sản phẩm. Tuyệt đối không thay đổi sản phẩm so với ảnh tham chiếu ban đầu, bối cảnh, nhân vật và trang phục trong suốt 8 giây.
  PHẦN 5: LỜI THOẠI (DÙNG CHO ĐỒNG BỘ GIỌNG NÓI CHI TIẾT):  
  - GIỚI TÍNH: ${voiceGender}.
  - NHÃN GIỌNG NÓI: "${voice}".
  - ĐẶC ĐIỂM CHI TIẾT (VÙNG MIỀN & ĐỘ TUỔI): "${voiceDetail}".
  - NỘI DUNG LỜI THOẠI: "${scriptText}"
  => Yêu cầu: Khớp môi (Lip-sync) hoàn hảo (nếu có mặt) và biểu cảm cực kỳ tự nhiên theo ngữ điệu vùng miền được chỉ định.
  PHẦN 6: CHẤT LƯỢNG KỸ THUẬT: 4K, 60fps, Không có nhạc nền, Không hiệu ứng chuyển cảnh.

  YÊU CẦU: Trả về 1 đoạn văn bản Tiếng Việt duy nhất mô tả chi tiết toàn bộ video. Không xuống dòng.`;

  const contents: any[] = [{ text: instructionPrompt }];
  if (productImageData) {
    contents.push({ inlineData: { mimeType: 'image/png', data: productImageData.split(',')[1] || productImageData } });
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
  }).catch((error: any) => {
    console.error("Lỗi tạo lời nhắc video KOC 2:", error);
    return "Lỗi khi tạo lời nhắc video.";
  });
};

/**
 * Phân tích chi tiết bối cảnh để đồng nhất 100% qua các cảnh.
 */
export const analyzeDetailedBackground = async (backgroundNote: string, backgroundPart: any | null): Promise<string> => {
  const prompt = `
    Nhiệm vụ: Phân tích và mở rộng mô tả bối cảnh (background) dưới đây thành một mô tả CỰC KỲ CHI TIẾT và CHUYÊN NGHIỆP để đảm bảo tính đồng nhất 100% khi tạo ảnh/video AI.
    
    Mô tả gốc: "${backgroundNote}"
    
    YÊU CẦU PHÂN TÍCH:
    1. CHI TIẾT KHÔNG GIAN: Mô tả loại phòng, kích thước ước lượng, phong cách thiết kế (VD: Hiện đại, Tối giản, Vintage...).
    2. CHI TIẾT VẬT LIỆU: Mô tả chất liệu sàn (gỗ, gạch, thảm), tường (sơn, giấy dán tường, ốp gỗ), trần nhà.
    3. CHI TIẾT NỘI THẤT & ĐỒ ĐẠC: Liệt kê các vật dụng cụ thể xuất hiện trong bối cảnh (bàn, ghế, kệ sách, cây xanh, tranh treo tường...) kèm theo màu sắc và vị trí của chúng.
    4. ÁNH SÁNG & KHÔNG KHÍ: Mô tả nguồn sáng (ánh sáng tự nhiên từ cửa sổ, đèn trần, đèn led decor), cường độ sáng, nhiệt độ màu (ấm, lạnh) và cảm giác chung của không gian.
    5. CHI TIẾT NHỎ (MICRO-DETAILS): Các chi tiết giúp tăng độ chân thực như bụi mịn trong nắng, vân gỗ, phản chiếu trên mặt kính...
    
    YÊU CẦU ĐẦU RA:
    - Trả về một đoạn văn bản Tiếng Việt súc tích nhưng đầy đủ các yếu tố trên.
    - Tập trung vào các từ khóa thị giác mạnh mẽ.
    - Mục tiêu là để AI có thể tái tạo lại CHÍNH XÁC bối cảnh này trong mọi lần tạo ảnh.
  `;

  const contents: any[] = [{ text: prompt }];
  if (backgroundPart) {
    contents.push({ text: "ẢNH THAM CHIẾU BỐI CẢNH:" });
    contents.push({ inlineData: backgroundPart });
  }

  return callWithAiFallback(async (ai) => {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: { parts: contents }
    });
    return response.text?.trim() || backgroundNote;
  }).catch((error) => {
    console.error("Lỗi phân tích bối cảnh:", error);
    return backgroundNote;
  });
};
