
import React, { useRef, useState } from 'react';
import { GeneratedImage, VideoPromptState } from '../types';
import { copyToClipboard } from '../utils/clipboard';
import { theme } from '../constants/colors';

export const KOC_POSES = [
  { "value": "", "label": "-- Chọn tư thế nhân vật --" },
  { "value": "hold_two_hands_front", "label": "Cầm sản phẩm bằng hai tay trước ngực" },
  { "value": "hold_one_hand_front", "label": "Cầm sản phẩm một tay ngang ngực" },
  { "value": "hold_and_point", "label": "Cầm sản phẩm và chỉ tay vào sản phẩm" },
  { "value": "stand_next_to_product", "label": "Đứng bên cạnh sản phẩm" },
  { "value": "product_on_table", "label": "Sản phẩm đặt trên bàn, nhân vật đứng phía sau" },
  { "value": "offer_to_camera", "label": "Đưa sản phẩm về phía camera" },
  { "value": "explain_with_hand", "label": "Cầm sản phẩm và giải thích bằng tay còn lại" },
  { "value": "inspect_product", "label": "Cúi nhìn, soi kỹ sản phẩm" },
  { "value": "rotate_product", "label": "Xoay sản phẩm để review các góc" },
  { "value": "compare_two_products", "label": "So sánh hai sản phẩm trên hai tay" },
  { "value": "product_near_face", "label": "Đặt sản phẩm gần mặt để so kích thước" },
  { "value": "using_product", "label": "Đang sử dụng sản phẩm thực tế" },
  { "value": "setup_product", "label": "Đang setup / lắp đặt sản phẩm" },
  { "value": "desk_usage", "label": "Sử dụng sản phẩm trên bàn làm việc" },
  { "value": "pov_thinking", "label": "Nhìn sản phẩm với vẻ suy tư (POV)" },
  { "value": "product_aside_story", "label": "Sản phẩm đặt bên cạnh – kể chuyện đời sống" },
  { "value": "realization_face", "label": "Nhìn sản phẩm với vẻ tỉnh ngộ / bất ngờ" },
  { "value": "cta_raise_product", "label": "Giơ sản phẩm lên cao (CTA)" },
  { "value": "cta_point_camera", "label": "Chỉ vào sản phẩm và nhìn thẳng camera" },
  { "value": "cta_thumb_up", "label": "Cầm sản phẩm và giơ ngón cái" },
  { "value": "cta_close_camera", "label": "Đưa sản phẩm sát camera (cận cảnh)" }
];

export const NONFACE_POSES = [
  { "value": "", "label": "-- Cách sản phẩm xuất hiện --" },
  { "value": "using_product", "label": "Đang sử dụng sản phẩm thực tế" },
  { "value": "on_table", "label": "Sản phẩm đặt trên bàn" },
  { "value": "hanging", "label": "Sản phẩm treo trên giá/kệ" },
  { "value": "holding_2_hands", "label": "Cầm sản phẩm 2 tay" },
  { "value": "holding_1_hand_pointing", "label": "Cầm sản phẩm 1 tay 1 tay chỉ vào sản phẩm" },
  { "value": "setting_up", "label": "Đang setup lắp đặt sản phẩm" },
  { "value": "raising_high", "label": "Giơ sản phẩm lên cao" }
];

export const CAMERA_ANGLES = [
  { value: "", label: "-- GÓC CHỤP SẢN PHẨM --" },
  { value: "front view", label: "CHÍNH DIỆN (0°)" },
  { value: "front-right quarter view", label: "NGHIÊNG 45° (FRONT-RIGHT)" },
  { value: "right side view", label: "GÓC NGANG 90° (RIGHT SIDE)" },
  { value: "left side view", label: "GÓC NGANG 270° (LEFT SIDE)" },
  { value: "front-left quarter view", label: "NGHIÊNG 315° (FRONT-LEFT)" }
];

export const CAMERA_SHOTS = [
  { value: "", label: "-- CHỌN GÓC QUAY --" },
  { value: "Góc rộng 0.5", label: "Góc rộng 0.5" },
  { value: "Góc trung cảnh góc 3/4", label: "Góc trung cảnh góc 3/4" },
  { value: "Góc cận cảnh", label: "Góc cận cảnh" }
];

export const NEW_CAMERA_SHOTS = [
  "TOÀN CẢNH",
  "TRUNG CẢNH",
  "CẬN CẢNH",
  "TRỰC DIỆN",
  "TRÊN XUỐNG",
  "DƯỚI LÊN",
  "SELFIE POV",
  "NGHIÊNG",
  "QUA VAI"
];

export const NEW_KOC_POSES = [
  "ĐANG ĐỨNG",
  "ĐANG NGỒI",
  "ĐANG NẰM NGẢ NGỚN",
  "ĐƯA 1 CÁNH TAY RA PHÍA TRƯỚC",
  "ĐƯA CẢ 2 TAY RA PHÍA TRƯỚC",
  "TAY KHÔNG CẦM GÌ CẢ",
  "LÒNG BÀN TAY ÚP XUỐNG",
  "LÒNG BÀN TAY NGỬA LÊN",
  "TƯ THẾ GIỚI THIỆU 1 CÁCH CHUYÊN NGHIỆP",
  "CẦM SẢN PHẨM BẰNG HAI TAY",
  "CẦM SẢN PHẨM MỘT TAY",
  "CẦM SẢN PHẨM VÀ CHỈ TAY VÀO SẢN PHẨM",
  "CẦM SẢN PHẨM VÀ GIẢI THÍCH BẰNG TAY CÒN LẠI",
  "ĐỨNG BÊN CẠNH SẢN PHẨM",
  "SẢN PHẨM ĐẶT TRÊN BÀN, NHÂN VẬT ĐỨNG PHÍA SAU",
  "SẢN PHẨM ĐẶT BÊN CẠNH (KỂ CHUYỆN ĐỜI SỐNG)",
  "SỬ DỤNG SẢN PHẨM TRÊN BÀN LÀM VIỆC",
  "ĐANG SỬ DỤNG SẢN PHẨM THỰC TẾ",
  "ĐANG SETUP / LẮP ĐẶT SẢN PHẨM",
  "ĐƯA SẢN PHẨM HƯỚNG VỀ PHÍA CAMERA",
  "SO SÁNH HAI SẢN PHẨM TRÊN HAI TAY"
];

export const IMAGE_FORMATS = [
  { value: "", label: "ĐỊNH DẠNG HÌNH ẢNH" },
  { value: "with_koc", label: "Có KOC (Tham chiếu nhân vật)" },
  { value: "no_character", label: "Không xuất hiện nhân vật (Chỉ sản phẩm)" },
  { value: "hands_only", label: "Có xuất hiện tay (Chỉ bàn tay)" },
  { value: "legs_only", label: "Đang đi sử dụng sản phẩm (cận chân)" }
];

interface ImageCardProps {
  label: string;
  imageData: GeneratedImage;
  videoPrompt: VideoPromptState;
  onGeneratePrompt: () => void;
  onRegenerate: () => void;
  onTranslate: (type: 'image' | 'video') => void;
  onUpload?: (file: File) => void;
  onDelete?: () => void;
  customPrompt: string;
  onCustomPromptChange: (text: string) => void;
  onPoseChange?: (pose: string) => void;
  pose?: string;
  onAngleChange?: (angle: string) => void;
  angle?: string;
  onFormatChange?: (format: string) => void;
  format?: string;
  onShotChange?: (shot: string) => void;
  shot?: string;
  onSpeakerChange?: (speaker: string) => void;
  speaker?: string;
  aspectRatio?: string;
  speakerOptions?: { value: string, label: string }[];
  poseOptions?: { value: string, label: string }[];
  outfitImage?: { url: string; loading: boolean };
  onOutfitUpload?: (file: File) => void;
  onOutfitDelete?: () => void;
  bgImage?: { url: string | null };
  onBgUpload?: (file: File) => void;
  onBgDelete?: () => void;
  imagePrompt?: VideoPromptState;
  onGenerateImagePrompt?: () => void;
  onApplyToAll?: () => void;
}

const ImageCard: React.FC<ImageCardProps> = ({ 
  label, 
  imageData, 
  videoPrompt, 
  onGeneratePrompt, 
  onRegenerate, 
  onTranslate,
  onUpload,
  onDelete,
  customPrompt,
  onCustomPromptChange,
  onPoseChange,
  pose,
  onAngleChange,
  angle,
  onFormatChange,
  format,
  onShotChange,
  shot,
  onSpeakerChange,
  speaker,
  aspectRatio = '9:16',
  speakerOptions,
  poseOptions = KOC_POSES,
  outfitImage,
  onOutfitUpload,
  onOutfitDelete,
  bgImage,
  onBgUpload,
  onBgDelete,
  imagePrompt,
  onGenerateImagePrompt,
  onApplyToAll
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const outfitInputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const [copyStatus, setCopyStatus] = useState<{[key: string]: boolean}>({});
  const [isShotDropdownOpen, setIsShotDropdownOpen] = useState(false);
  const [isPoseDropdownOpen, setIsPoseDropdownOpen] = useState(false);

  const currentShots = shot ? shot.split(',').map(s => s.trim()).filter(Boolean) : [];
  const toggleShot = (item: string) => {
    let nextShots;
    if (currentShots.includes(item)) {
      nextShots = currentShots.filter(s => s !== item);
    } else {
      nextShots = [...currentShots, item];
    }
    onShotChange?.(nextShots.join(', '));
  };
  const clearShot = (e: React.MouseEvent) => {
    e.stopPropagation();
    onShotChange?.("");
  };

  const currentPoses = pose ? pose.split(',').map(p => p.trim()).filter(Boolean) : [];
  const togglePose = (item: string) => {
    let nextPoses;
    if (currentPoses.includes(item)) {
      nextPoses = currentPoses.filter(p => p !== item);
    } else {
      nextPoses = [...currentPoses, item];
    }
    onPoseChange?.(nextPoses.join(', '));
  };
  const clearPose = (e: React.MouseEvent) => {
    e.stopPropagation();
    onPoseChange?.("");
  };

  const handleCopy = async (text: string, type: string) => {
    const success = await copyToClipboard(text);
    if (success) {
      setCopyStatus(prev => ({ ...prev, [type]: true }));
      setTimeout(() => {
        setCopyStatus(prev => ({ ...prev, [type]: false }));
      }, 2000);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0] && onUpload) {
      onUpload(e.target.files[0]);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    if (!onUpload) return;
    const clipboardData = e.clipboardData;
    if (!clipboardData) return;

    // Try items first
    const items = clipboardData.items;
    if (items) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const file = items[i].getAsFile();
          if (file) {
            onUpload(file);
            return;
          }
        }
      }
    }

    // Fallback to files
    if (clipboardData.files && clipboardData.files.length > 0) {
      for (let i = 0; i < clipboardData.files.length; i++) {
        if (clipboardData.files[i].type.startsWith('image/')) {
          onUpload(clipboardData.files[i]);
          return;
        }
      }
    }
  };

  const handleBgPaste = (e: React.ClipboardEvent) => {
    if (!onBgUpload) return;
    const items = e.clipboardData.items;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        const file = items[i].getAsFile();
        if (file) {
          onBgUpload(file);
          return;
        }
      }
    }
  };

  const handleBgDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!onBgUpload) return;
    const files = e.dataTransfer.files;
    if (files && files.length > 0 && files[0].type.startsWith('image/')) {
      onBgUpload(files[0]);
    }
  };

  const handleOutfitDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!onOutfitUpload) return;
    const files = e.dataTransfer.files;
    if (files && files.length > 0 && files[0].type.startsWith('image/')) {
      onOutfitUpload(files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!onUpload) return;
    const files = e.dataTransfer.files;
    if (files && files.length > 0 && files[0].type.startsWith('image/')) {
      onUpload(files[0]);
    }
  };

  const getAspectClass = (ratio: string) => {
    switch (ratio) {
      case '16:9': return 'aspect-[16/9]';
      case '3:4': return 'aspect-[3/4]';
      case '4:3': return 'aspect-[4/3]';
      case '1:1': return 'aspect-square';
      case '9:16':
      default: return 'aspect-[9/16]';
    }
  };

  return (
    <div className={`flex flex-col ${theme.colors.cardBackground} rounded-xl shadow-sm border ${theme.colors.borderLight} relative`}>
      {/* Header */}
      <div className={`px-4 py-3 ${theme.colors.secondaryBg} border-b ${theme.colors.borderLight} flex justify-between items-center notranslate rounded-t-xl`} translate="no">
        <div className="flex items-center gap-2">
           <span className={`font-semibold text-sm ${theme.colors.textPrimary}`}>{label} Visual</span>
           {onOutfitUpload && (
              <div className="flex items-center gap-1 ml-2">
                 <div 
                    onClick={() => outfitInputRef.current?.click()}
                    onDragOver={handleDragOver}
                    onDrop={handleOutfitDrop}
                    className={`w-8 h-8 rounded-lg border-2 border-dashed flex items-center justify-center cursor-pointer transition-all overflow-hidden relative ${
                       outfitImage?.url ? 'border-brand-primary' : `${theme.colors.borderLight} hover:border-brand-primary/80`
                    }`}
                    title="Tải ảnh trang phục tham chiếu"
                 >
                    {outfitImage?.url ? (
                       <>
                          <img src={outfitImage.url} className="w-full h-full object-cover" alt="Outfit" />
                          <button 
                             onClick={(e) => { e.stopPropagation(); onOutfitDelete?.(); }}
                             className="absolute -top-1 -right-1 w-4 h-4 bg-brand-primary text-white rounded-full flex items-center justify-center shadow-sm hover:bg-brand-primary-hover z-10"
                          >
                             <svg className="w-2 h-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} d="M6 18L18 6M6 6l12 12" /></svg>
                          </button>
                       </>
                    ) : (
                       <svg className={`w-4 h-4 ${theme.colors.textSecondary}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                    )}
                    <input 
                       type="file" 
                       ref={outfitInputRef} 
                       onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) onOutfitUpload(file);
                          if (outfitInputRef.current) outfitInputRef.current.value = '';
                       }} 
                       className="hidden" 
                       accept="image/*" 
                    />
                 </div>
                 <span className={`text-xs font-bold ${theme.colors.textSecondary} uppercase tracking-tighter`}>Outfit</span>
              </div>
           )}
            {onBgUpload && (
              <div className="flex items-center gap-1 ml-2">
                 <div 
                    onClick={() => bgInputRef.current?.click()}
                    onPaste={handleBgPaste}
                    onDragOver={handleDragOver}
                    onDrop={handleBgDrop}
                    tabIndex={0}
                    className={`w-8 h-8 rounded-lg border-2 border-dashed flex items-center justify-center cursor-pointer transition-all overflow-hidden relative focus:outline-none focus:ring-1 focus:ring-brand-primary ${
                       bgImage?.url ? 'border-brand-primary' : `${theme.colors.borderLight} hover:border-brand-primary/80`
                    }`}
                    title="Dán hoặc tải ảnh bối cảnh tham chiếu"
                 >
                    {bgImage?.url ? (
                       <>
                          <img src={bgImage.url} className="w-full h-full object-cover" alt="Background" />
                          <button 
                             onClick={(e) => { e.stopPropagation(); onBgDelete?.(); }}
                             className="absolute -top-1 -right-1 w-4 h-4 bg-brand-primary text-white rounded-full flex items-center justify-center shadow-sm hover:bg-brand-primary-hover z-10"
                          >
                             <svg className="w-2 h-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={4} d="M6 18L18 6M6 6l12 12" /></svg>
                          </button>
                       </>
                    ) : (
                       <svg className={`w-4 h-4 ${theme.colors.textSecondary}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                    )}
                    <input 
                       type="file" 
                       ref={bgInputRef} 
                       onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) onBgUpload(file);
                          if (bgInputRef.current) bgInputRef.current.value = '';
                       }} 
                       className="hidden" 
                       accept="image/*" 
                    />
                 </div>
                 <span className={`text-xs font-bold ${theme.colors.textSecondary} uppercase tracking-tighter`}>Bối cảnh</span>
              </div>
            )}
        </div>
        {(imageData.loading || videoPrompt.loading) && <span className="text-xs text-brand-primary animate-pulse">Generating...</span>}
      </div>

      {/* Image Display Area */}
      <div 
        onPaste={handlePaste}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onClick={(e) => e.currentTarget.focus()}
        tabIndex={0}
        className={`${getAspectClass(aspectRatio)} relative ${theme.colors.secondaryBg} w-full group focus:outline-none focus:ring-2 focus:ring-brand-primary cursor-pointer`}
      >
        {imageData.url ? (
          <>
            <img 
              src={imageData.url} 
              alt={`${label} generated`} 
              className="w-full h-full object-cover"
            />
            {onDelete && (
              <button 
                onClick={onDelete}
                className="absolute top-2 right-2 w-8 h-8 bg-brand-primary text-white rounded-full flex items-center justify-center shadow-lg hover:bg-brand-primary-hover transition-all z-10"
                title="Xóa hình ảnh"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            {imageData.loading ? (
              <div className="w-8 h-8 border-4 border-brand-primary border-t-transparent rounded-full animate-spin mb-2"></div>
            ) : imageData.error ? (
              <div className="flex flex-col items-center gap-2">
                 <span className="text-brand-primary text-xs">{imageData.error}</span>
                 <button onClick={onRegenerate} className="px-4 py-2 bg-brand-primary text-white rounded-lg text-xs font-bold shadow-md">Thử lại</button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-4">
                <span className={`text-xs uppercase font-bold tracking-widest px-4 ${theme.colors.textSecondary}`}>Kịch bản đã sẵn sàng</span>
                
                <button 
                    onClick={onRegenerate} 
                    className={`w-48 py-3 ${theme.colors.buttonPrimary} text-white rounded-xl text-xs font-black shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2 uppercase`}
                >
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" clipRule="evenodd" /></svg>
                    TẠO ẢNH AI
                </button>

                <button 
                    onClick={() => fileInputRef.current?.click()} 
                    className={`w-48 py-3 ${theme.colors.secondaryBg} hover:${theme.colors.borderLight} ${theme.colors.textPrimary} rounded-xl text-xs font-black shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 uppercase`}
                >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
                    TẢI ẢNH LÊN
                </button>
                <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept="image/*" />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Select Pose, Angle, Shot & Custom Prompt Input */}
      <div className={`px-3 py-2 ${theme.colors.secondaryBg} border-t ${theme.colors.borderLight} space-y-2`}>

        {onFormatChange && (
          <div className="space-y-1.5">
            {onApplyToAll && (
              <button
                type="button"
                onClick={onApplyToAll}
                className="w-full text-[10px] font-black transition-all rounded-lg py-1.5 px-2 flex items-center justify-center gap-1.5 uppercase tracking-wide cursor-pointer shadow-sm active:scale-95 border"
                style={{
                  color: 'var(--primary-color)',
                  borderColor: 'var(--primary-color)',
                  backgroundColor: 'rgba(var(--primary-color), 0.05)'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--primary-color)';
                  e.currentTarget.style.color = '#ffffff';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(var(--primary-color), 0.05)';
                  e.currentTarget.style.color = 'var(--primary-color)';
                }}
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
                Áp dụng cho tất cả
              </button>
            )}
            <select 
              value={format || ""} 
              onChange={(e) => onFormatChange(e.target.value)}
              className={`w-full text-xs font-bold p-2.5 rounded-lg border outline-none transition-all shadow-sm uppercase min-h-[42px] ${
                format 
                ? 'bg-brand-primary text-white border-brand-primary-hover' 
                : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
              }`}
            >
              {IMAGE_FORMATS.map(opt => (
                <option 
                  key={opt.value} 
                  value={opt.value} 
                  className={`${theme.colors.cardBackground} ${theme.colors.textPrimary} font-bold`}
                >
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {onAngleChange && (
          <select 
            value={angle || ""} 
            onChange={(e) => onAngleChange(e.target.value)}
            className={`w-full text-xs font-black p-2 rounded border outline-none transition-all shadow-sm uppercase ${
              angle 
              ? 'bg-brand-primary text-white border-brand-primary-hover' 
              : `${theme.colors.cardBackground} ${theme.colors.textSecondary} ${theme.colors.borderLight}`
            }`}
          >
            {CAMERA_ANGLES.map(opt => (
              <option 
                key={opt.value} 
                value={opt.value} 
                className={`${theme.colors.cardBackground} ${theme.colors.textPrimary} font-bold`}
              >
                {opt.label}
              </option>
            ))}
          </select>
        )}

        {onSpeakerChange && speakerOptions && (
          <select 
            value={speaker || ""} 
            onChange={(e) => onSpeakerChange(e.target.value)}
            className={`w-full text-xs font-black p-2 rounded border outline-none transition-all shadow-sm uppercase ${
              speaker 
              ? 'bg-brand-primary text-white border-brand-primary-hover' 
              : `${theme.colors.cardBackground} ${theme.colors.textSecondary} ${theme.colors.borderLight}`
            }`}
          >
            <option value="">-- CHỌN NGƯỜI NÓI --</option>
            {speakerOptions.map(opt => (
              <option 
                key={opt.value} 
                value={opt.value} 
                className={`${theme.colors.cardBackground} ${theme.colors.textPrimary} font-bold`}
              >
                {opt.label}
              </option>
            ))}
          </select>
        )}

        {onShotChange && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsShotDropdownOpen(!isShotDropdownOpen)}
              className="w-full text-xs font-bold p-2.5 rounded border border-slate-200 outline-none transition-all shadow-sm flex items-center justify-between text-left bg-white text-slate-800 hover:bg-slate-50 uppercase min-h-[42px]"
            >
              <span className="whitespace-normal break-words flex-1 text-left pr-2 py-0.5">
                {currentShots.length > 0 ? `GÓC QUAY: ${currentShots.join(', ')}` : "CHỌN GÓC QUAY"}
              </span>
              <svg className={`w-4 h-4 ml-1 shrink-0 transition-transform ${isShotDropdownOpen ? 'rotate-180 text-blue-500' : 'text-slate-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {isShotDropdownOpen && (
              <>
                <div className="fixed inset-0 z-40 bg-transparent" onClick={() => setIsShotDropdownOpen(false)} />
                <div className="absolute right-0 mt-1 z-50 bg-white border border-slate-200 rounded-xl shadow-xl p-3 animate-fadeIn text-left max-h-80 overflow-y-auto w-[280px] sm:w-[340px] md:w-[400px] lg:w-[450px] select-none">
                  <div className="text-[10px] text-slate-400 font-extrabold uppercase mb-2.5 tracking-wider border-b border-slate-100 pb-1 flex justify-between items-center font-sans">
                    <span>Chọn góc quay</span>
                    {currentShots.length > 0 && (
                      <button type="button" onClick={clearShot} className="text-red-500 hover:text-red-600 font-extrabold normal-case">Xóa hết</button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {NEW_CAMERA_SHOTS.map(opt => {
                      const isSelected = currentShots.includes(opt);
                      return (
                        <label 
                          key={opt} 
                          className={`flex items-center gap-2 p-2.5 rounded-lg border cursor-pointer transition-all text-xs font-bold uppercase ${
                            isSelected 
                              ? 'shadow-sm'                               : 'border-slate-100 bg-slate-50 hover:bg-slate-100/90 text-slate-700 hover:border-slate-200'
                          }`}
                          style={isSelected ? { borderColor: 'var(--primary-color)', color: 'var(--primary-color)', backgroundColor: 'rgba(var(--primary-color), 0.05)' } : {}}
                        >
                          <input 
                            type="checkbox"
                            style={{ accentColor: 'var(--primary-color)' }}
                            className="rounded border-slate-300 w-4 h-4 shrink-0"
                            checked={isSelected}
                            onChange={() => toggleShot(opt)}
                          />
                          <span className="leading-tight whitespace-normal break-words flex-1 text-xs">{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsShotDropdownOpen(false)}
                    className="w-full mt-3 py-2.5 text-white text-[11px] font-black rounded-lg tracking-wider uppercase transition-colors text-center shadow-lg hover:opacity-90 active:scale-[0.98]"
                    style={{ backgroundColor: 'var(--primary-color)' }}
                  >
                    Đóng
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {onPoseChange && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsPoseDropdownOpen(!isPoseDropdownOpen)}
              className="w-full text-xs font-bold p-2.5 rounded border border-slate-200 outline-none transition-all shadow-sm flex items-center justify-between text-left bg-white text-slate-800 hover:bg-slate-50 uppercase min-h-[42px]"
            >
              <span className="whitespace-normal break-words flex-1 text-left pr-2 py-0.5">
                {currentPoses.length > 0 ? `TƯ THẾ: ${currentPoses.join(', ')}` : "CHỌN TƯ THẾ NHÂN VẬT"}
              </span>
              <svg className={`w-4 h-4 ml-1 shrink-0 transition-transform ${isPoseDropdownOpen ? 'rotate-180 text-indigo-500' : 'text-slate-400'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {isPoseDropdownOpen && (
              <>
                <div className="fixed inset-0 z-40 bg-transparent" onClick={() => setIsPoseDropdownOpen(false)} />
                <div className="absolute right-0 mt-1 z-50 bg-white border border-slate-200 rounded-xl shadow-xl p-3 animate-fadeIn text-left max-h-80 overflow-y-auto w-[280px] sm:w-[340px] md:w-[400px] lg:w-[450px] select-none">
                  <div className="text-[10px] text-slate-400 font-extrabold uppercase mb-2.5 tracking-wider border-b border-slate-100 pb-1 flex justify-between items-center font-sans">
                    <span>Chọn tư thế nhân vật</span>
                    {currentPoses.length > 0 && (
                      <button type="button" onClick={clearPose} className="text-red-500 hover:text-red-600 font-extrabold normal-case">Xóa hết</button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto pr-1">
                    {NEW_KOC_POSES.map(opt => {
                      const isSelected = currentPoses.includes(opt);
                      return (
                        <label 
                          key={opt} 
                          className={`flex items-center gap-2.5 p-2 rounded-lg border cursor-pointer transition-all text-xs font-bold uppercase ${
                            isSelected 
                              ? 'shadow-sm' 
                              : 'border-slate-100 bg-slate-50 hover:bg-slate-100/90 text-slate-700 hover:border-slate-200'
                          }`}
                          style={isSelected ? { borderColor: 'var(--primary-color)', color: 'var(--primary-color)', backgroundColor: 'rgba(var(--primary-color), 0.05)' } : {}}
                        >
                          <input 
                            type="checkbox"
                            style={{ accentColor: 'var(--primary-color)' }}
                            className="rounded border-slate-300 w-4 h-4 shadow-sm shrink-0"
                            checked={isSelected}
                            onChange={() => togglePose(opt)}
                          />
                          <span className="leading-tight whitespace-normal break-words flex-1 text-xs">{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsPoseDropdownOpen(false)}
                    className="w-full mt-3 py-2.5 bg-[#2D2D2D] hover:bg-slate-800 text-white text-[11px] font-black rounded-lg tracking-wider uppercase transition-colors text-center shadow-lg"
                  >
                    Đóng
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        <textarea
          value={customPrompt || ''}
          onChange={(e) => onCustomPromptChange(e.target.value)}
          placeholder="Ghi chú thêm (VD: bối cảnh quán cafe, xóa sản phẩm...)"
          className={`w-full text-xs p-2 rounded border ${theme.colors.borderLight} focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/20 outline-none resize-none ${theme.colors.cardBackground} ${theme.colors.textPrimary} placeholder:${theme.colors.textSecondary} font-medium`}
          rows={2}
        />
      </div>

      {/* Action Footer */}
      <div className={`p-3 border-t ${theme.colors.borderLight} ${theme.colors.cardBackground} flex flex-wrap gap-2 ${(!imagePrompt?.visible && !videoPrompt.visible) ? 'rounded-b-xl' : ''}`}>
        <button
          onClick={onRegenerate}
          disabled={imageData.loading}
          className={`flex-1 min-w-[80px] py-2 px-2 rounded-lg text-xs font-bold transition-all border ${theme.colors.borderLight} ${theme.colors.textPrimary} hover:${theme.colors.secondaryBg} flex items-center justify-center gap-2 notranslate ${
            imageData.loading ? 'opacity-50 cursor-not-allowed' : ''
          }`}
          translate="no"
        >
          {imageData.loading && <div className={`w-3 h-3 border-2 ${theme.colors.textSecondary} border-t-${theme.colors.textPrimary} rounded-full animate-spin`} />}
          <span>{imageData.url ? "Tạo lại AI" : "Tạo ảnh AI"}</span>
        </button>
        
        {onGenerateImagePrompt && (
          <button
            onClick={onGenerateImagePrompt}
            disabled={imageData.loading || imagePrompt?.loading}
            className={`flex-1 min-w-[80px] py-2 px-2 rounded-lg text-xs font-bold transition-all border ${theme.colors.borderLight} ${theme.colors.textPrimary} hover:${theme.colors.secondaryBg} flex items-center justify-center gap-2 notranslate ${
              (imageData.loading || imagePrompt?.loading) ? 'opacity-50 cursor-not-allowed' : ''
            }`}
            translate="no"
          >
            {imagePrompt?.loading && <div className={`w-3 h-3 border-2 ${theme.colors.textSecondary} border-t-${theme.colors.textPrimary} rounded-full animate-spin`} />}
            <span>Prompt Ảnh</span>
          </button>
        )}
        
        <button
          onClick={onGeneratePrompt}
          disabled={!imageData.url || videoPrompt.loading || imageData.loading}
          className={`flex-1 min-w-[80px] py-2 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 active:scale-95 notranslate ${
            !imageData.url || imageData.loading
              ? `${theme.colors.secondaryBg} ${theme.colors.textSecondary} cursor-not-allowed`
              : videoPrompt.loading
                ? 'bg-brand-primary/10 text-brand-primary cursor-wait'
                : 'text-white shadow-md'
          }`}
          style={(!imageData.url || imageData.loading || videoPrompt.loading) ? {} : { backgroundColor: 'var(--primary-color)' }}
          translate="no"
        >
          {videoPrompt.loading && <div className={`w-3 h-3 border-2 rounded-full animate-spin ${videoPrompt.loading ? 'border-brand-primary/30 border-t-brand-primary' : 'border-white/30 border-t-white'}`} />}
          <span>{videoPrompt.loading ? 'Writing...' : 'Video Prompt'}</span>
        </button>
      </div>

      {/* Image Prompt Result Overlay */}
      {imagePrompt?.visible && (
        <div className={`p-3 bg-slate-900 border-t border-slate-800 ${!videoPrompt.visible ? 'rounded-b-xl' : ''}`}>
           <div className="flex justify-between items-center mb-2">
             <h4 className="text-blue-400 text-xs uppercase font-bold tracking-wider">Image Prompt</h4>
             <div className="flex gap-2">
               <button 
                 onClick={() => handleCopy(imagePrompt.text, 'imagePrompt')}
                 className={`text-xs underline font-bold transition-colors w-16 text-right ${copyStatus['imagePrompt'] ? 'text-green-400' : 'text-slate-400 hover:text-white'}`}
               >
                 {copyStatus['imagePrompt'] ? 'Copied!' : 'Copy'}
               </button>
             </div>
           </div>
           {imagePrompt.loading ? (
             <div className="h-24 flex items-center justify-center bg-slate-950 rounded border border-slate-800">
                <div className="w-5 h-5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin"></div>
             </div>
           ) : (
             <textarea 
               readOnly 
               onClick={(e) => (e.target as HTMLTextAreaElement).select()}
               className="w-full h-24 bg-slate-950 text-slate-300 text-xs p-2 rounded border border-slate-800 focus:outline-none resize-none font-mono"
               value={imagePrompt.text}
             />
           )}
        </div>
      )}

      {/* Video Prompt Result Overlay */}
      {videoPrompt.visible && (
        <div className={`p-3 bg-slate-900 border-t border-slate-800 rounded-b-xl`}>
           <div className="flex justify-between items-center mb-2">
             <h4 className="text-brand-primary text-xs uppercase font-bold tracking-wider">VEO-3 Prompt</h4>
             <div className="flex gap-2">
               <button 
                  onClick={() => onTranslate('video')}
                 disabled={videoPrompt.translating}
                 className="text-xs text-brand-primary hover:text-brand-primary-hover font-bold"
               >
                 {videoPrompt.translating ? '...' : 'Dịch'}
               </button>
               <button 
                 onClick={() => handleCopy(videoPrompt.text, 'video')}
                 className={`text-xs underline font-bold transition-colors w-16 text-right ${copyStatus['video'] ? 'text-green-400' : 'text-slate-400 hover:text-white'}`}
               >
                 {copyStatus['video'] ? 'Copied!' : 'Copy'}
               </button>
             </div>
           </div>
           {videoPrompt.loading ? (
             <div className="h-24 flex items-center justify-center bg-slate-950 rounded border border-slate-800">
                <div className="w-5 h-5 border-2 border-brand-primary border-t-transparent rounded-full animate-spin"></div>
             </div>
           ) : (
             <textarea 
               readOnly 
               onClick={(e) => (e.target as HTMLTextAreaElement).select()}
               className="w-full h-24 bg-slate-950 text-slate-300 text-xs p-2 rounded border border-slate-800 focus:outline-none resize-none font-mono"
               value={videoPrompt.text}
             />
           )}
        </div>
      )}
    </div>
  );
};

export default ImageCard;
