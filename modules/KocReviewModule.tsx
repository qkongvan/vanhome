import React, { useState, useEffect, useRef } from 'react';
import { ScriptPartKey, ScriptParts } from '../types';
import { safeSaveToLocalStorage } from '../utils/storage';
import * as service from '../services/kocReviewService';
import ScriptSection from '../components/ScriptSection';
import ImageCard, { KOC_POSES, CAMERA_ANGLES } from '../components/ImageCard';
import { HOOK_LAYOUTS, BDS_HOOKS } from '../components/45hook';
import { copyToClipboard } from '../utils/clipboard';
import { theme } from '../constants/colors';
import { User, Shirt, ShoppingBag, Image, Zap, Sparkles, Trash2, Camera, ChevronDown, Sliders, Settings, Upload, Scissors, Brain, MessageSquare, RefreshCw } from 'lucide-react';

declare var JSZip: any;

const BOCUC_LAYOUTS = HOOK_LAYOUTS.slice(0, 27);
const GENERAL_HOOKS = HOOK_LAYOUTS.filter((item, idx) => idx >= 29 && item !== "Tự sáng tạo" && item.trim() !== "");

const LAYOUT_OPTIONS = HOOK_LAYOUTS;


const SCENE_COUNT_OPTIONS = Array.from({ length: 13 }, (_, i) => {
  const count = i + 3;
  const seconds = count * 8;
  return { count, label: `${count} cảnh - ${seconds}s` };
});

const VOICE_OPTIONS = [
  "Giọng miền Bắc 20-30 tuổi",
  "Giọng miền Nam 20-30 tuổi",
  "Giọng miền Bắc 50-60 tuổi",
  "Giọng miền Nam 50-60 tuổi",
  "Giọng miền Bắc 60-80 tuổi",
  "Giọng miền Nam 60-80 tuổi",
  "Giọng miền Bắc 5-10 tuổi",
  "Giọng miền Nam 5-10 tuổi"
];

const ASPECT_RATIO_OPTIONS = [
  { value: '9:16', label: '9:16 Dọc' },
  { value: '16:9', label: '16:9 Ngang' },
  { value: '3:4', label: '3:4 Dọc' },
  { value: '4:3', label: '4:3 Ngang' },
  { value: '1:1', label: '1:1 Vuông' }
];

const ADDRESSING_OPTIONS = [
  "em - anh chị",
  "em - các bác",
  "tôi - các bạn",
  "tớ - các cậu",
  "mình - các bạn",
  "tao - mày",
  "tui - mấy bà",
  "tui - mấy ní",
  "tui - các bác",
  "tui - mấy ông",
  "mình - cả nhà",
  "mình - mọi người"
];

interface KocReviewModuleProps {
  language?: string;
}

const KocReviewModule: React.FC<KocReviewModuleProps> = ({ language = 'vi' }) => {
  const storageKey = "koc_project_v1_instance";
  const [state, setState] = useState<any>({
    faceFile: null,
    facePreviewUrl: null,
    outfitFile: null,
    outfitPreviewUrl: null,
    processedOutfitUrl: null,
    isExtractingOutfit: false,
    backgroundFile: null,
    backgroundPreviewUrl: null,
    characterDescription: '',
    gender: 'Nữ',
    voice: 'Giọng miền Bắc 20-30 tuổi',
    addressing: '',
    targetAudience: '',
    imageStyle: 'Realistic',
    sceneCount: 5,
    productFiles: [], 
    productPreviewUrls: [],
    productName: '',
    keyword: '',
    scriptTone: '',
    productSize: '',
    scriptNote: '', 
    visualNote: '',
    scriptLayout: '',
    layoutCategory: 'bocuc',
    customLayout: '',
    aspectRatio: '9:16',
    isGeneratingScript: false,
    isAnalyzingBackground: false,
    isRegeneratingPart: {},
    script: null,
    images: {},
    imagePrompts: {},
    videoPrompts: {}
  });
  const [copyStatus, setCopyStatus] = useState<{[key: string]: boolean}>({});
  const [activeMediaTab, setActiveMediaTab] = useState<'product' | 'face' | 'outfit' | 'background' | 'settings' | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const handleCopy = async (text: string, id: string) => {
    const success = await copyToClipboard(text);
    if (success) {
      setCopyStatus(prev => ({ ...prev, [id]: true }));
      setTimeout(() => {
        setCopyStatus(prev => ({ ...prev, [id]: false }));
      }, 2000);
    }
  };

  const productInputRef = useRef<HTMLInputElement>(null);
  const faceInputRef = useRef<HTMLInputElement>(null);
  const outfitInputRef = useRef<HTMLInputElement>(null);
  const backgroundInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          const safeSceneCount = typeof parsed.sceneCount === 'object' ? (parsed.sceneCount.count || 5) : (parsed.sceneCount || 5);
          
          let inferredCategory = parsed.layoutCategory;
          if (!inferredCategory) {
            const layout = parsed.scriptLayout || '';
            if (layout === 'Tự sáng tạo' || layout === 'TỰ CHỌN') {
              inferredCategory = 'custom';
            } else if (BDS_HOOKS.includes(layout)) {
              inferredCategory = 'bds';
            } else if (GENERAL_HOOKS.includes(layout)) {
              inferredCategory = 'hook';
            } else {
              inferredCategory = 'bocuc';
            }
          }

          setState((prev: any) => ({
            ...prev,
            ...parsed,
            layoutCategory: inferredCategory,
            sceneCount: safeSceneCount,
            productFiles: [],
            faceFile: null,
            outfitFile: null,
            backgroundFile: null,
            isGeneratingScript: false,
            isExtractingOutfit: false,
            isRegeneratingPart: {},
            imagePrompts: parsed.imagePrompts || {}
          }));
        }
      }
    } catch (e) {
      console.error("Failed to restore KOC state", e);
    }
  }, []);

  useEffect(() => {
    const { isGeneratingScript, isExtractingOutfit, isRegeneratingPart, productFiles, faceFile, outfitFile, backgroundFile, ...persistentData } = state;
    safeSaveToLocalStorage(storageKey, persistentData);
  }, [state]);

  useEffect(() => {
    const handleGlobalPaste = (e: ClipboardEvent) => {
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.getAttribute('contenteditable') === 'true')
      ) {
        return;
      }

      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf("image") !== -1) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            if (activeMediaTab === 'face') {
              setState((prev: any) => ({
                ...prev,
                faceFile: blob,
                facePreviewUrl: URL.createObjectURL(blob)
              }));
            } else if (activeMediaTab === 'outfit') {
              setState((prev: any) => ({
                ...prev,
                outfitFile: blob,
                outfitPreviewUrl: URL.createObjectURL(blob),
                processedOutfitUrl: null
              }));
            } else if (activeMediaTab === 'product') {
              setState((prev: any) => {
                const updatedFiles = [...prev.productFiles, blob].slice(0, 3);
                const updatedUrls = updatedFiles.map((f: File) => URL.createObjectURL(f));
                return {
                  ...prev,
                  productFiles: updatedFiles,
                  productPreviewUrls: updatedUrls
                };
              });
            } else if (activeMediaTab === 'background') {
              setState((prev: any) => ({
                ...prev,
                backgroundFile: blob,
                backgroundPreviewUrl: URL.createObjectURL(blob)
              }));
            }
            break;
          }
        }
      }
    };

    window.addEventListener('paste', handleGlobalPaste);
    return () => {
      window.removeEventListener('paste', handleGlobalPaste);
    };
  }, [activeMediaTab]);

  useEffect(() => {
    const handleExport = async () => {
      const getBase64 = async (file: File | null, fallbackUrl: string | null) => {
        if (file) {
          const part = await service.fileToGenerativePart(file);
          return `data:${part.mimeType};base64,${part.data}`;
        }
        if (!fallbackUrl) return "";
        if (fallbackUrl.startsWith('data:')) return fallbackUrl;
        if (fallbackUrl.startsWith('blob:')) {
          try {
            const response = await fetch(fallbackUrl);
            const blob = await response.blob();
            return new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(reader.result as string);
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
          } catch (e) {
            console.error("Failed to convert blob to base64", e);
            return "";
          }
        }
        return "";
      };

      const productImagesBase64 = await Promise.all(
        state.productFiles.length > 0 
          ? state.productFiles.map((f: File) => getBase64(f, null))
          : state.productPreviewUrls.map((url: string) => url.startsWith('data:') ? Promise.resolve(url) : Promise.resolve(""))
      );

      const faceBase64 = await getBase64(state.faceFile, state.facePreviewUrl);
      const outfitBase64 = await getBase64(state.outfitFile, state.outfitPreviewUrl);
      const backgroundBase64 = await getBase64(state.backgroundFile, state.backgroundPreviewUrl);

      const activeKeys = Array.from({ length: state.sceneCount }, (_, i) => `v${i + 1}`);
      const exportData = activeKeys.map((key, index) => ({
        stt: index + 1,
        inputs: {
          productName: state.productName,
          keyword: state.keyword,
          targetAudience: state.targetAudience,
          characterDescription: state.characterDescription,
          processedOutfitUrl: state.processedOutfitUrl,
          visualNote: state.visualNote,
          scriptNote: state.scriptNote, 
          inputMedia: {
            productImages: productImagesBase64.filter(i => i),
            faceImage: faceBase64,
            outfitImage: outfitBase64,
            backgroundImage: backgroundBase64
          },
          settings: {
            gender: state.gender,
            voice: state.voice,
            addressing: state.addressing,
            imageStyle: state.imageStyle,
            scriptLayout: state.scriptLayout,
            aspectRatio: state.aspectRatio,
            pose: state.images[key]?.pose || '',
            angle: state.images[key]?.angle || '',
            shot: state.images[key]?.shot || '',
            customPrompt: state.images[key]?.customPrompt || ''
          }
        },
        script: state.script ? state.script[key] : '',
        outputImage: state.images[key]?.url || '',
        videoPrompt: state.videoPrompts[key]?.text || ''
      }));

      window.dispatchEvent(new CustomEvent('EXPORT_DATA_READY', { 
        detail: { data: exportData, moduleName: 'KOC_Project_2_Complete' } 
      }));
    };

    const smartFind = (obj: any, keys: string[]) => {
      if (!obj) return undefined;
      const lowerKeys = keys.map(k => k.toLowerCase());
      const foundKey = Object.keys(obj).find(k => lowerKeys.includes(k.toLowerCase()));
      return foundKey ? obj[foundKey] : undefined;
    };

    const handleImport = async (e: any) => {
      const importedData = e.detail;
      if (!Array.isArray(importedData) || importedData.length === 0) return;

      const firstItem = importedData[0];
      const inputs = smartFind(firstItem, ['inputs', 'input', 'data']) || {};
      const settings = smartFind(inputs, ['settings', 'config']) || {};
      const media = smartFind(inputs, ['inputMedia', 'media']) || {};

      const newState = {
        ...state,
        productName: smartFind(inputs, ['productName', 'name']) || state.productName,
        keyword: smartFind(inputs, ['keyword', 'usp']) || state.keyword,
        targetAudience: smartFind(inputs, ['targetAudience', 'audience']) || state.targetAudience,
        characterDescription: smartFind(inputs, ['characterDescription', 'character']) || state.characterDescription,
        processedOutfitUrl: smartFind(inputs, ['processedOutfitUrl', 'outfit_img']) || state.processedOutfitUrl,
        visualNote: smartFind(inputs, ['visualNote']) || state.visualNote,
        scriptNote: smartFind(inputs, ['scriptNote', 'note']) || state.scriptNote,
        gender: smartFind(settings, ['gender']) || state.gender,
        voice: smartFind(settings, ['voice']) || state.voice,
        addressing: smartFind(settings, ['addressing', 'xưng hô']) || state.addressing,
        imageStyle: smartFind(settings, ['imageStyle']) || state.imageStyle,
        scriptLayout: smartFind(settings, ['scriptLayout', 'layout']) || state.scriptLayout,
        aspectRatio: smartFind(settings, ['aspectRatio', 'ratio']) || state.aspectRatio || '9:16',
        sceneCount: importedData.length,
        productPreviewUrls: smartFind(media, ['productImages', 'images']) || [],
        facePreviewUrl: smartFind(media, ['faceImage', 'face']) || "",
        outfitPreviewUrl: smartFind(media, ['outfitImage', 'outfit_img']) || "",
        backgroundPreviewUrl: smartFind(media, ['backgroundImage', 'background']) || "",
        script: {},
        images: {},
        imagePrompts: {},
        videoPrompts: {}
      };

      const total = importedData.length;
      for (let i = 0; i < total; i++) {
        const item = importedData[i];
        const itemInputs = smartFind(item, ['inputs', 'input']) || {};
        const itemSettings = smartFind(itemInputs, ['settings']) || {};
        const itemSegmentData = smartFind(itemInputs, ['segmentData']) || {};
        const key = `v${i + 1}`;

        newState.script[key] = smartFind(item, ['script', 'content', 'text']) || '';
        newState.images[key] = {
          url: smartFind(item, ['outputImage', 'image', 'base64']) || '',
          loading: false,
          pose: smartFind(itemSettings, ['pose']) || '',
          angle: smartFind(itemSettings, ['angle']) || '',
          shot: smartFind(itemSettings, ['shot']) || '',
          format: smartFind(itemSettings, ['format']) || '',
          customPrompt: smartFind(itemSettings, ['customPrompt']) || smartFind(itemSegmentData, ['characterIdea']) || ''
        };
        newState.imagePrompts[key] = { text: '', loading: false, visible: false };
        newState.videoPrompts[key] = {
          text: smartFind(item, ['videoPrompt', 'prompt']) || '',
          loading: false,
          visible: !!smartFind(item, ['videoPrompt', 'prompt'])
        };

        const percent = Math.round(((i + 1) / total) * 100);
        window.dispatchEvent(new CustomEvent('IMPORT_DATA_PROGRESS', { 
          detail: { percent, complete: i === total - 1 } 
        }));
        await new Promise(r => setTimeout(r, 50));
      }

      setState(newState);
    };

    window.addEventListener('REQUEST_EXPORT_DATA', handleExport);
    window.addEventListener('REQUEST_IMPORT_DATA', handleImport);
    return () => {
      window.removeEventListener('REQUEST_EXPORT_DATA', handleExport);
      window.removeEventListener('REQUEST_IMPORT_DATA', handleImport);
    };
  }, [state]);

  const handleProductFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const selectedFiles = Array.from(e.target.files);
      const updatedFiles = [...state.productFiles, ...selectedFiles].slice(0, 3);
      const updatedUrls = updatedFiles.map(f => URL.createObjectURL(f));
      setState((prev: any) => ({
        ...prev,
        productFiles: updatedFiles,
        productPreviewUrls: updatedUrls
      }));
    }
    if (productInputRef.current) productInputRef.current.value = "";
  };

  const removeProductFile = (idx: number) => {
    setState((prev: any) => {
      const updatedFiles = prev.productFiles.filter((_: any, i: number) => i !== idx);
      const updatedPreviewUrls = prev.productPreviewUrls.filter((_: any, i: number) => i !== idx);
      return {
        ...prev,
        productFiles: updatedFiles,
        productPreviewUrls: updatedPreviewUrls
      };
    });
  };

  const removeFaceFile = (e: React.MouseEvent) => {
    e.stopPropagation();
    setState((prev: any) => ({
      ...prev,
      faceFile: null,
      facePreviewUrl: null
    }));
    if (faceInputRef.current) faceInputRef.current.value = "";
  };

  const removeOutfitFile = (e: React.MouseEvent) => {
    e.stopPropagation();
    setState((prev: any) => ({
      ...prev,
      outfitFile: null,
      outfitPreviewUrl: null,
      processedOutfitUrl: null
    }));
    if (outfitInputRef.current) outfitInputRef.current.value = "";
  };

  const removeBackgroundFile = (e: React.MouseEvent) => {
    e.stopPropagation();
    setState((prev: any) => ({
      ...prev,
      backgroundFile: null,
      backgroundPreviewUrl: null
    }));
    if (backgroundInputRef.current) backgroundInputRef.current.value = "";
  };

  const handleFaceFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setState((prev: any) => ({
        ...prev,
        faceFile: file,
        facePreviewUrl: URL.createObjectURL(file)
      }));
    }
  };

  const handleOutfitFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setState((prev: any) => ({
        ...prev,
        outfitFile: file,
        outfitPreviewUrl: URL.createObjectURL(file),
        processedOutfitUrl: null
      }));
    }
  };

  const handleBackgroundFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setState((prev: any) => ({
        ...prev,
        backgroundFile: file,
        backgroundPreviewUrl: URL.createObjectURL(file)
      }));
    }
  };

  const handlePasteImage = (e: React.ClipboardEvent, callback: (file: File) => void) => {
    const items = e.clipboardData.items;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf("image") !== -1) {
        const blob = items[i].getAsFile();
        if (blob) {
          callback(blob);
        }
      }
    }
  };

  const handlePasteProductImage = (e: React.ClipboardEvent) => {
    handlePasteImage(e, (file) => {
      setState((prev: any) => {
        const updatedFiles = [...prev.productFiles, file].slice(0, 3);
        const updatedUrls = updatedFiles.map((f: File) => URL.createObjectURL(f));
        return {
          ...prev,
          productFiles: updatedFiles,
          productPreviewUrls: updatedUrls
        };
      });
    });
  };

  const handlePasteFaceImage = (e: React.ClipboardEvent) => {
    handlePasteImage(e, (file) => {
      setState((prev: any) => ({
        ...prev,
        faceFile: file,
        facePreviewUrl: URL.createObjectURL(file)
      }));
    });
  };

  const handlePasteOutfitImage = (e: React.ClipboardEvent) => {
    handlePasteImage(e, (file) => {
      setState((prev: any) => ({
        ...prev,
        outfitFile: file,
        outfitPreviewUrl: URL.createObjectURL(file),
        processedOutfitUrl: null
      }));
    });
  };

  const handlePasteBackgroundImage = (e: React.ClipboardEvent) => {
    handlePasteImage(e, (file) => {
      setState((prev: any) => ({
        ...prev,
        backgroundFile: file,
        backgroundPreviewUrl: URL.createObjectURL(file)
      }));
    });
  };

  const handleExtractOutfit = async () => {
    let part = null;
    if (state.outfitFile) {
        part = await service.fileToGenerativePart(state.outfitFile);
    } else if (state.outfitPreviewUrl?.startsWith('data:')) {
        part = { mimeType: 'image/png', data: state.outfitPreviewUrl.split(',')[1] };
    }

    if (!part) return;
    setState(p => ({ ...p, isExtractingOutfit: true }));
    try {
      const imgUrl = await service.extractOutfitImage(part);
      setState(p => ({ ...p, processedOutfitUrl: imgUrl, isExtractingOutfit: false }));
    } catch (e) {
      console.error(e);
      setState(p => ({ ...p, isExtractingOutfit: false }));
    }
  };

  const handleAnalyzeBackground = async () => {
    if (!state.scriptNote && !state.backgroundPreviewUrl) {
      alert("Vui lòng nhập mô tả hoặc tải ảnh bối cảnh.");
      return;
    }

    setState(p => ({ ...p, isAnalyzingBackground: true }));
    try {
      let bgPart = null;
      if (state.backgroundFile) {
        bgPart = await service.fileToGenerativePart(state.backgroundFile);
      } else if (state.backgroundPreviewUrl?.startsWith('data:')) {
        bgPart = { mimeType: 'image/png', data: state.backgroundPreviewUrl.split(',')[1] };
      }

      const detailedBg = await service.analyzeDetailedBackground(state.scriptNote, bgPart);
      setState(p => ({ ...p, scriptNote: detailedBg, isAnalyzingBackground: false }));
    } catch (e) {
      console.error(e);
      setState(p => ({ ...p, isAnalyzingBackground: false }));
      alert("Lỗi khi phân tích bối cảnh.");
    }
  };

  const handleGenerate = async () => {
    const activeKeys = Array.from({ length: state.sceneCount }, (_, i) => `v${i + 1}`);
    const initialImages: any = {};
    const initialPrompts: any = {};
    const initialImagePrompts: any = {};
    activeKeys.forEach(k => {
      initialImages[k] = { url: '', loading: false, customPrompt: '', pose: '', format: '', shot: '' };
      initialPrompts[k] = { text: '', loading: false, visible: false };
      initialImagePrompts[k] = { text: '', loading: false, visible: false };
    });

    setState((prev: any) => ({
      ...prev,
      isGeneratingScript: true,
      script: null,
      images: initialImages,
      imagePrompts: initialImagePrompts,
      videoPrompts: initialPrompts
    }));

    try {
      let imageParts: any[] = [];
      if (state.productFiles.length > 0) {
        imageParts = await Promise.all(state.productFiles.map((file: File) => service.fileToGenerativePart(file)));
      } else if (state.productPreviewUrls.length > 0) {
        imageParts = state.productPreviewUrls
          .filter((url: string) => url && url.startsWith('data:'))
          .map((url: string) => ({
            mimeType: 'image/png',
            data: url.split(',')[1]
          }));
      }

      let layoutToUse = state.scriptLayout;
      if (state.layoutCategory === 'custom' || layoutToUse === 'Tự sáng tạo' || layoutToUse === 'TỰ CHỌN') {
        layoutToUse = state.customLayout || 'Tự sáng tạo';
      } else if (!layoutToUse) {
        if (state.layoutCategory === 'bds') {
          layoutToUse = BDS_HOOKS[Math.floor(Math.random() * BDS_HOOKS.length)];
        } else if (state.layoutCategory === 'hook') {
          layoutToUse = GENERAL_HOOKS[Math.floor(Math.random() * GENERAL_HOOKS.length)];
        } else {
          layoutToUse = BOCUC_LAYOUTS[Math.floor(Math.random() * BOCUC_LAYOUTS.length)];
        }
      }

      const script = await service.generateKocScript(
        imageParts,
        state.productName || "Sản phẩm KOC chất lượng cao",
        state.keyword || "Tiện lợi, thiết kế sang trọng, tối ưu chi phí, chất lượng bền bỉ",
        state.scriptTone || "sôi nổi, lôi cuốn, vui vẻ",
        state.productSize || "Standard",
        state.scriptNote || "",
        layoutToUse,
        state.gender || "Nữ",
        state.voice || "Giọng miền Bắc 20-30 tuổi",
        state.addressing || "em - các bác",
        state.sceneCount || 5,
        state.targetAudience || "Mọi người",
        language
      );
      setState((prev: any) => ({ ...prev, script, scriptLayout: layoutToUse }));
    } catch (e) {
      console.error(e);
      alert("Có lỗi xảy ra khi tạo kịch bản: " + (e instanceof Error ? e.message : String(e)));
    } finally {
      setState((prev: any) => ({ ...prev, isGeneratingScript: false }));
    }
  };

  const handleRegenerateScriptPart = async (key: string) => {
    if (state.isGeneratingScript || state.isRegeneratingPart[key] || !state.script) return;
    
    setState((p: any) => ({ 
      ...p, 
      isRegeneratingPart: { ...p.isRegeneratingPart, [key]: true } 
    }));
    
    try {
      let imageParts = [];
      if (state.productFiles.length > 0) {
        imageParts = await Promise.all(state.productFiles.map((file: File) => service.fileToGenerativePart(file)));
      } else {
        imageParts = state.productPreviewUrls.map((url: string) => ({
          mimeType: 'image/png',
          data: url.split(',')[1]
        }));
      }

      const newPartContent = await service.regenerateKocScriptPart(
        imageParts,
        state.productName,
        state.keyword,
        key,
        state.script[key],
        state.script,
        state.gender,
        state.voice,
        state.addressing,
        (state.layoutCategory === 'custom' || state.scriptLayout === 'Tự sáng tạo' || state.scriptLayout === 'TỰ CHỌN') ? state.customLayout : state.scriptLayout,
        state.targetAudience,
        language
      );
      
      setState((p: any) => ({
        ...p,
        script: { ...p.script, [key]: newPartContent },
        isRegeneratingPart: { ...p.isRegeneratingPart, [key]: false }
      }));
    } catch (error) {
      console.error("Regen script part failed", error);
      setState((p: any) => ({ 
        ...p, 
        isRegeneratingPart: { ...p.isRegeneratingPart, [key]: false } 
      }));
    }
  };

  const handleGenerateImagePromptForKey = async (key: string) => {
    const currentPose = state.images[key]?.pose || "";
    const poseLabel = KOC_POSES.find(p => p.value === currentPose)?.label || currentPose || "";
    const imageFormat = state.images[key]?.format || "";
    const shot = state.images[key]?.shot || "";

    setState((prev: any) => ({
      ...prev,
      imagePrompts: {
        ...prev.imagePrompts,
        [key]: { ...prev.imagePrompts[key], loading: true, visible: true }
      }
    }));

    try {
      const getPart = async (url: string | null) => {
        if (!url) return null;
        if (url.startsWith('data:')) return { mimeType: 'image/png', data: url.split(',')[1] };
        try {
          const res = await fetch(url);
          const blob = await res.blob();
          return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve({ mimeType: blob.type, data: (reader.result as string).split(',')[1] });
            reader.readAsDataURL(blob);
          });
        } catch (e) { return null; }
      };

      const productParts = state.productFiles.length > 0 
        ? await Promise.all(state.productFiles.map((file: File) => service.fileToGenerativePart(file)))
        : await Promise.all(state.productPreviewUrls.map((url: string) => getPart(url)));

      const facePart = await getPart(state.facePreviewUrl);
      const outfitPart = await getPart(state.processedOutfitUrl || state.outfitPreviewUrl);
      const bgPart = await getPart(state.backgroundPreviewUrl);

      const prompt = await service.generateKocImagePromptAI(
        state.productName,
        state.script[key],
        state.characterDescription,
        state.images[key]?.customPrompt,
        state.gender,
        state.voice,
        state.imageStyle,
        state.scriptNote,
        state.visualNote,
        poseLabel,
        imageFormat,
        shot,
        productParts.filter(p => p !== null),
        facePart,
        outfitPart,
        bgPart,
        productParts.filter(p => p !== null).length > 0,
        state.aspectRatio,
        language
      );

      setState((prev: any) => ({
        ...prev,
        imagePrompts: {
          ...prev.imagePrompts,
          [key]: { text: prompt, loading: false, visible: true }
        }
      }));
    } catch (error) {
      console.error("Generate image prompt failed", error);
      setState((prev: any) => ({
        ...prev,
        imagePrompts: {
          ...prev.imagePrompts,
          [key]: { ...prev.imagePrompts[key], loading: false }
        }
      }));
    }
  };

  const handleGenImageForKey = async (key: string) => {
    setState((prev: any) => ({ ...prev, images: { ...prev.images, [key]: { ...prev.images[key], loading: true } } }));
    try {
      let productParts = [];
      if (state.productFiles.length > 0) {
        productParts = await Promise.all(state.productFiles.map((file: File) => service.fileToGenerativePart(file)));
      } else {
        productParts = state.productPreviewUrls.map((url: string) => ({
          mimeType: 'image/png',
          data: url.split(',')[1]
        }));
      }

      const getPart = async (file: File | null, url: string | null) => {
        if (file) return await service.fileToGenerativePart(file);
        if (url?.startsWith('data:')) return { mimeType: 'image/png', data: url.split(',')[1] };
        return null;
      };

      const facePart = await getPart(state.faceFile, state.facePreviewUrl);
      
      const outfitPart = state.processedOutfitUrl 
        ? { mimeType: 'image/png', data: state.processedOutfitUrl.split(',')[1] }
        : await getPart(state.outfitFile, state.outfitPreviewUrl);

      const bgRefPart = await getPart(state.backgroundFile, state.backgroundPreviewUrl);

      const currentPoseKey = state.images[key]?.pose || "";
      const poseLabel = KOC_POSES.find(p => p.value === currentPoseKey)?.label || currentPoseKey || "";

      const currentFormat = state.images[key]?.format || "";
      const currentShot = state.images[key]?.shot || "";

      const url = await service.generateKocImage(
        productParts,
        facePart,
        outfitPart,
        "", 
        state.productName,
        state.script[key],
        state.characterDescription,
        state.images[key]?.customPrompt,
        state.gender,
        state.imageStyle,
        state.scriptNote,
        state.visualNote,
        poseLabel,
        bgRefPart,
        currentFormat,
        currentShot,
        state.aspectRatio,
        language
      );
      setState((prev: any) => ({ ...prev, images: { ...prev.images, [key]: { ...prev.images[key], url, loading: false } } }));
    } catch (e) {
      console.error(e);
      setState((prev: any) => ({ ...prev, images: { ...prev.images, [key]: { ...prev.images[key], loading: false, error: 'Failed' } } }));
    }
  };

  const handleUploadImageForKey = (key: string, file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const b64 = e.target?.result as string;
      setState((prev: any) => ({
        ...prev,
        images: {
          ...prev.images,
          [key]: { ...prev.images[key], url: b64, loading: false }
        }
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteImageForKey = (key: string) => {
    setState((prev: any) => ({
      ...prev,
      images: {
        ...prev.images,
        [key]: { ...prev.images[key], url: '', loading: false }
      }
    }));
  };

  const handleApplyVisualSettingsToAll = (sourceKey: string) => {
    setState((p: any) => {
      const sourceImage = p.images[sourceKey] || {};
      const { format = '', shot = '', pose = '' } = sourceImage;
      const updatedImages = { ...p.images };
      
      const sceneLen = typeof p.sceneCount === 'object' ? (p.sceneCount.count || 0) : (p.sceneCount || 0);
      Array.from({ length: sceneLen }, (_, i) => `v${i + 1}`).forEach((k) => {
        updatedImages[k] = {
          ...(updatedImages[k] || {}),
          format,
          shot,
          pose
        };
      });
      
      return {
        ...p,
        images: updatedImages
      };
    });
  };

  const handleBulkImage = async () => {
    const keys = Array.from({ length: state.sceneCount }, (_, i) => `v${i + 1}`);
    for (const key of keys) {
      await handleGenImageForKey(key);
    }
  };

  const handleGeneratePromptForKey = async (key: string) => {
    setState(p => ({ ...p, videoPrompts: { ...p.videoPrompts, [key]: { ...p.videoPrompts[key], loading: true, visible: true } } }));
    try {
      let productImageData = "";
      if (state.productFiles.length > 0) {
        const p = await service.fileToGenerativePart(state.productFiles[0]);
        productImageData = p.data;
      } else if (state.productPreviewUrls.length > 0) {
        productImageData = state.productPreviewUrls[0].split(',')[1];
      }

      const noProductKeywords = ["không có sản phẩm", "xóa sản phẩm", "không xuất hiện sản phẩm", "bỏ sản phẩm", "không thấy sản phẩm", "no product", "remove product", "without product"];
      const customPrompt = state.images[key]?.customPrompt || "";
      const isNoProduct = noProductKeywords.some(kw => customPrompt.toLowerCase().includes(kw));
      const currentFormat = state.images[key]?.format || "";

      const prompt = await service.generateKocVeoPrompt(
        state.productName,
        state.script[key],
        state.gender,
        state.voice,
        productImageData,
        state.images[key].url,
        isNoProduct,
        state.imageStyle,
        currentFormat,
        language
      );
      setState(p => ({ ...p, videoPrompts: { ...p.videoPrompts, [key]: { text: prompt, loading: false, visible: true } } }));
    } catch (e) {
      setState(p => ({ ...p, videoPrompts: { ...p.videoPrompts, [key]: { ...p.videoPrompts[key], loading: false } } }));
    }
  };

  const handleBulkImagePrompt = async () => {
    const keys = Array.from({ length: state.sceneCount }, (_, i) => `v${i + 1}`);
    for (const key of keys) {
      await handleGenerateImagePromptForKey(key);
    }
  };

  const handleBulkPrompt = async () => {
    const keys = Array.from({ length: state.sceneCount }, (_, i) => `v${i + 1}`);
    for (const key of keys) {
      await handleGeneratePromptForKey(key);
    }
  };

  const downloadAllImages = async () => {
    if (typeof JSZip === 'undefined') {
      alert("Đang tải thư viện nén, vui lòng thử lại sau giây lát.");
      return;
    }

    const zip = new JSZip();
    const activeKeys = Array.from({ length: state.sceneCount }, (_, i) => `v${i + 1}`);
    let count = 0;

    for (let i = 0; i < activeKeys.length; i++) {
      const key = activeKeys[i];
      const imageData = state.images[key];
      if (imageData?.url) {
        const base64Data = imageData.url.split(',')[1];
        if (base64Data) {
          const fileName = `${String(i + 1).padStart(2, '0')}.png`;
          zip.file(fileName, base64Data, { base64: true });
          count++;
        }
      }
    }

    if (count === 0) {
      alert("Không có ảnh nào để tải xuống.");
      return;
    }

    const content = await zip.generateAsync({ type: "blob" });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(content as any);
    link.download = `koc_images_2_${state.productName || 'project'}.zip`;
    link.click();
  };

  const downloadAllPrompts = () => {
    const activeKeys = Array.from({ length: state.sceneCount }, (_, i) => `v${i + 1}`);
    const text = activeKeys
      .map(key => state.videoPrompts[key]?.text || "")
      .filter(t => t.trim().length > 0)
      .map(t => t.replace(/\n/g, ' '))
      .join('\n');

    if (!text) {
      alert("Vui lòng tạo Video Prompt trước khi tải xuống.");
      return;
    }

    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob as any);
    const link = document.createElement('a');
    link.href = url;
    link.download = `video_prompts_2_${state.productName || 'koc'}.txt`;
    link.click();
  };

  const downloadAllImagePrompts = () => {
    const activeKeys = Array.from({ length: state.sceneCount }, (_, i) => `v${i + 1}`);
    const text = activeKeys
      .map(key => state.imagePrompts[key]?.text || "")
      .filter(t => t.trim().length > 0)
      .map(t => t.replace(/\n/g, ' '))
      .join('\n');

    if (!text) {
      alert("Vui lòng tạo Prompt Ảnh trước khi tải xuống.");
      return;
    }

    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob as any);
    const link = document.createElement('a');
    link.href = url;
    link.download = `image_prompts_2_${state.productName || 'koc'}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const hasGeneratedItems = state.script && Object.values(state.images || {}).some((img: any) => img.url);

  const currentSceneCount = typeof state.sceneCount === 'object' ? (state.sceneCount.count || 0) : (state.sceneCount || 0);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 koc-review-v2-container">
      <style dangerouslySetInnerHTML={{ __html: `
        .koc-review-v2-container .text-sm, 
        .koc-review-v2-container .text-base, 
        .koc-review-v2-container input, 
        .koc-review-v2-container select, 
        .koc-review-v2-container textarea {
          border-color: #ccc !important;
        }
      ` }} />
      <div className="bg-white rounded-2xl shadow-md border border-slate-200/80 p-6 mb-8 text-slate-800 font-sans">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* LEFT COLUMN */}
          <div className="md:col-span-6 flex flex-col gap-5">
            {/* ROW 1: TÊN SẢN PHẨM & ĐỐI TƯỢNG */}
            <div className="grid grid-cols-12 gap-3">
              <div className="col-span-8 flex flex-col gap-1.5">
                <label className="text-slate-500 text-[11px] font-bold tracking-wider uppercase">Tên sản phẩm</label>
                <input 
                  type="text" 
                  value={state.productName} 
                  onChange={e => setState(p => ({ ...p, productName: e.target.value }))} 
                  placeholder="Nhập tên sản phẩm..." 
                  className="w-full bg-slate-50/60 border border-slate-200 rounded-xl px-4 py-3 text-slate-900 text-sm placeholder-slate-400 outline-none focus:bg-white focus:border-blue-500 transition-all focus:ring-1 focus:ring-blue-500/20 font-medium"
                />
              </div>
              <div className="col-span-4 flex flex-col gap-1.5">
                <label className="text-slate-500 text-[11px] font-bold tracking-wider uppercase">Đối tượng</label>
                <input 
                  type="text" 
                  value={state.targetAudience} 
                  onChange={e => setState(p => ({ ...p, targetAudience: e.target.value }))} 
                  placeholder="Ví dụ: Gen Z" 
                  className="w-full bg-slate-50/60 border border-slate-200 rounded-xl px-4 py-3 text-slate-900 text-sm placeholder-slate-400 outline-none focus:bg-white focus:border-blue-500 transition-all focus:ring-1 focus:ring-blue-500/20 font-medium"
                />
              </div>
            </div>

            {/* ROW 2: USP (LỢI THẾ BÁN HÀNG) */}
            <div className="flex flex-col gap-1.5">
              <label className="text-slate-500 text-[11px] font-bold tracking-wider uppercase">USP (Lợi thế bán hàng)</label>
              <textarea
                value={state.keyword}
                onChange={e => setState(p => ({ ...p, keyword: e.target.value }))}
                placeholder="Điểm khác biệt nhất của sản phẩm, liệt kê các tính năng nổi bật..."
                className="w-full bg-slate-50/60 border border-slate-200 rounded-xl p-4 text-slate-900 text-sm placeholder-slate-400 outline-none h-[116px] focus:bg-white focus:border-blue-500 transition-all focus:ring-1 focus:ring-blue-500/20 font-medium resize-none leading-relaxed"
              />
            </div>

            {/* ROW 3: BỐI CẢNH KHÔNG GIAN & MÔ TẢ NHÂN VẬT */}
            <div className="grid grid-cols-12 gap-3">
              <div className="col-span-6 flex flex-col gap-1.5">
                <label className="text-slate-500 text-[11px] font-bold tracking-wider uppercase">Bối cảnh không gian</label>
                <input 
                  type="text" 
                  value={state.scriptNote} 
                  onChange={e => setState(p => ({ ...p, scriptNote: e.target.value }))} 
                  placeholder="Ví dụ: Phòng ngủ hiện đại..." 
                  className="w-full bg-slate-50/60 border border-slate-200 rounded-xl px-4 py-3 text-slate-900 text-sm placeholder-slate-400 outline-none focus:bg-white focus:border-blue-500 transition-all focus:ring-1 focus:ring-blue-500/20 font-medium"
                />
              </div>
              <div className="col-span-6 flex flex-col gap-1.5">
                <label className="text-slate-500 text-[11px] font-bold tracking-wider uppercase">Mô tả nhân vật</label>
                <input 
                  type="text" 
                  value={state.characterDescription} 
                  onChange={e => setState(p => ({ ...p, characterDescription: e.target.value }))} 
                  placeholder="Ví dụ: Nữ trẻ trung, tóc dài..." 
                  className="w-full bg-slate-50/60 border border-slate-200 rounded-xl px-4 py-3 text-slate-900 text-sm placeholder-slate-400 outline-none focus:bg-white focus:border-blue-500 transition-all focus:ring-1 focus:ring-blue-500/20 font-medium"
                />
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN */}
          <div className="md:col-span-6 flex flex-col justify-between gap-5">
            {/* ROW 1: BỐ CỤC KỊCH BẢN & HOOK */}
            <div className="flex flex-col gap-2.5 bg-slate-50/50 p-3.5 rounded-2xl border border-slate-100">
              {/* 4 Chấm Lựa Chọn (Radio Buttons) */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {[
                  { id: 'bocuc', label: 'Bố cục kịch bản' },
                  { id: 'hook', label: 'Hook' },
                  { id: 'bds', label: 'Hook BĐS' },
                  { id: 'custom', label: 'Tự sáng tạo' }
                ].map((cat) => {
                  const isChecked = state.layoutCategory === cat.id;
                  return (
                    <label 
                      key={cat.id}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border cursor-pointer select-none transition-all ${
                        isChecked 
                          ? 'border-blue-500 bg-blue-50/40 text-blue-700 font-semibold shadow-sm' 
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-800'
                      }`}
                    >
                      <input 
                        type="radio"
                        name="layoutCategory"
                        value={cat.id}
                        checked={isChecked}
                        onChange={() => {
                          let defaultVal = "";
                          if (cat.id === 'custom') {
                            defaultVal = "Tự sáng tạo";
                          }
                          setState(p => ({ 
                            ...p, 
                            layoutCategory: cat.id,
                            scriptLayout: defaultVal
                          }));
                        }}
                        className="w-3.5 h-3.5 text-blue-600 border-slate-300 focus:ring-blue-500 cursor-pointer"
                      />
                      <span className="text-[11.5px] whitespace-nowrap">{cat.label}</span>
                    </label>
                  );
                })}
              </div>

              {/* Select Dropdown (hidden if 'custom') */}
              {state.layoutCategory !== 'custom' && (
                <div className="relative mt-1">
                  <select 
                    value={state.scriptLayout} 
                    onChange={e => setState(p => ({ ...p, scriptLayout: e.target.value }))} 
                    className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 text-slate-800 text-sm outline-none focus:bg-white focus:border-blue-500 transition-all focus:ring-1 focus:ring-blue-500/20 font-medium appearance-none cursor-pointer pr-10 shadow-sm"
                  >
                    <option value="">RANDOM (Tất cả)</option>
                    {state.layoutCategory === 'bocuc' && BOCUC_LAYOUTS.map(o => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                    {state.layoutCategory === 'hook' && GENERAL_HOOKS.map(o => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                    {state.layoutCategory === 'bds' && BDS_HOOKS.map(o => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                  <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <ChevronDown className="w-4 h-4" />
                  </div>
                </div>
              )}

              {/* Textarea for Custom Layout */}
              {state.layoutCategory === 'custom' && (
                <textarea
                  value={state.customLayout}
                  onChange={e => setState(p => ({ ...p, customLayout: e.target.value }))}
                  placeholder="Tự điền bố cục hoặc câu hook theo nhu cầu của bạn..."
                  className="w-full bg-white border border-slate-200 rounded-xl p-3 text-slate-900 text-sm placeholder-slate-400 outline-none h-24 mt-1 focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20 transition-all resize-none shadow-sm"
                />
              )}
            </div>

            {/* ROW 2: GIỌNG ĐỌC AI, GIỚI TÍNH, SỐ CẢNH, XƯNG HÔ */}
            <div className="grid grid-cols-12 gap-3">
              {/* GIỌNG ĐỌC AI (cols: 5) */}
              <div className="col-span-12 sm:col-span-5 flex flex-col gap-1.5">
                <label className="text-slate-500 text-[11px] font-bold tracking-wider uppercase">Giọng đọc AI</label>
                <div className="relative">
                  <select 
                    value={state.voice} 
                    onChange={e => setState(p => ({ ...p, voice: e.target.value }))} 
                    className="w-full bg-slate-50/60 border border-slate-200 rounded-xl px-4 py-3 text-slate-800 text-sm outline-none focus:bg-white focus:border-blue-500 transition-all font-medium appearance-none cursor-pointer pr-8 text-ellipsis overflow-hidden whitespace-nowrap"
                  >
                    {VOICE_OPTIONS.map(v => (
                      <option key={v} value={v}>
                        {v.replace("Giọng miền Bắc", "Giọng Hà Nội miền Bắc").replace("Giọng miền Nam", "Giọng Sài Gòn miền Nam")}
                      </option>
                    ))}
                  </select>
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <ChevronDown className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>

              {/* GIỚI TÍNH (cols: 2) */}
              <div className="col-span-6 sm:col-span-2 flex flex-col gap-1.5">
                <label className="text-slate-500 text-[11px] font-bold tracking-wider uppercase text-center sm:text-left">Giới tính</label>
                <div className="relative">
                  <select 
                    value={state.gender} 
                    onChange={e => setState(p => ({ ...p, gender: e.target.value }))} 
                    className="w-full bg-slate-50/60 border border-slate-200 rounded-xl px-3 py-3 text-slate-800 text-sm outline-none focus:bg-white focus:border-blue-500 transition-all font-bold appearance-none cursor-pointer pr-7 text-center"
                  >
                    <option value="Nữ">Nữ</option>
                    <option value="Nam">Nam</option>
                  </select>
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <ChevronDown className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>

              {/* SỐ CẢNH (cols: 2) */}
              <div className="col-span-6 sm:col-span-2 flex flex-col gap-1.5">
                <label className="text-slate-500 text-[11px] font-bold tracking-wider uppercase text-center sm:text-left">Số cảnh</label>
                <div className="relative">
                  <select 
                    value={currentSceneCount} 
                    onChange={e => setState(p => ({ ...p, sceneCount: parseInt(e.target.value) }))} 
                    className="w-full bg-slate-50/60 border border-slate-200 rounded-xl px-3 py-3 text-slate-800 text-sm outline-none focus:bg-white focus:border-blue-500 transition-all font-bold appearance-none cursor-pointer pr-7 text-center"
                  >
                    {SCENE_COUNT_OPTIONS.map(opt => (
                      <option key={opt.count} value={opt.count}>
                        {opt.count} cảnh
                      </option>
                    ))}
                  </select>
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <ChevronDown className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>

              {/* XƯNG HÔ (cols: 3) */}
              <div className="col-span-12 sm:col-span-3 flex flex-col gap-1.5">
                <label className="text-slate-500 text-[11px] font-bold tracking-wider uppercase">Xưng hô</label>
                <div className="relative">
                  <input 
                    list="addressing-list-3"
                    value={state.addressing} 
                    onChange={e => setState(p => ({ ...p, addressing: e.target.value }))}
                    placeholder="em - các bác"
                    className="w-full bg-slate-50/60 border border-slate-200 rounded-xl px-3 py-3 text-slate-900 text-sm outline-none focus:bg-white focus:border-blue-500 transition-all font-semibold"
                  />
                  <datalist id="addressing-list-3">
                    {ADDRESSING_OPTIONS.map(opt => <option key={opt} value={opt} />)}
                  </datalist>
                </div>
              </div>
            </div>

            {/* ROW 3: THAM CHIẾU HÌNH ẢNH & TẠO KỊCH BẢN BUTTON */}
            <div className="flex flex-col sm:flex-row items-end justify-between gap-4 pt-4 border-t border-slate-100/30">
              <div className="space-y-2 flex-1 w-full text-left">
                <label className="block text-[#113165] text-[10px] font-black tracking-wider uppercase">Tham chiếu hình ảnh</label>
                <div className="flex items-start gap-2.5">
                  {/* FACE REF BUTTON */}
                  <div className="relative flex flex-col items-center">
                    <div
                      onClick={() => {
                        setActiveMediaTab('face');
                        faceInputRef.current?.click();
                      }}
                      onPaste={handlePasteFaceImage}
                      tabIndex={0}
                      title="Mặt mẫu reference (Click để chọn hoặc Ctrl+V để dán)"
                      className={`group relative w-12 h-12 rounded-xl border flex items-center justify-center transition-all duration-200 active:scale-95 cursor-pointer focus:outline-none focus:ring-2 ${activeMediaTab === 'face' ? 'ring-2 bg-slate-50/10' : state.facePreviewUrl ? 'border-solid bg-slate-50/10 shadow-sm' : 'border-dashed border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50 text-slate-400'}`}
                      style={{
                        borderColor: activeMediaTab === 'face' ? 'var(--primary-color)' : (state.facePreviewUrl ? 'var(--primary-color)' : undefined),
                        boxShadow: activeMediaTab === 'face' ? '0 0 0 2px var(--primary-color)' : undefined
                      }}
                    >
                      {state.facePreviewUrl ? (
                        <img src={state.facePreviewUrl} className="w-full h-full object-cover rounded-xl" alt="face preview" />
                      ) : (
                        <User className="w-4.5 h-4.5 text-slate-400 group-hover:text-slate-600 transition-colors" />
                      )}
                      {state.facePreviewUrl && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeFaceFile(e);
                          }}
                          className="absolute -top-1.5 -right-1.5 w-4.5 h-4.5 bg-red-500 hover:bg-red-600 text-white rounded-full flex items-center justify-center shadow-md active:scale-90 transition-all z-10 border border-white"
                          title="Xóa ảnh"
                        >
                          <span className="leading-none text-[10px] font-bold">×</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* OUTFIT REF BUTTON */}
                  <div className="relative flex flex-col items-center">
                    <div
                      onClick={() => {
                        setActiveMediaTab('outfit');
                        outfitInputRef.current?.click();
                      }}
                      onPaste={handlePasteOutfitImage}
                      tabIndex={0}
                      title="Trang phục reference (Click để chọn hoặc Ctrl+V để dán)"
                      className={`group relative w-12 h-12 rounded-xl border flex items-center justify-center transition-all duration-200 active:scale-95 cursor-pointer focus:outline-none focus:ring-2 ${activeMediaTab === 'outfit' ? 'ring-2 bg-slate-50/10' : (state.outfitPreviewUrl || state.processedOutfitUrl) ? 'border-solid bg-slate-50/10 shadow-sm' : 'border-dashed border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50 text-slate-400'}`}
                      style={{
                        borderColor: activeMediaTab === 'outfit' ? 'var(--primary-color)' : ((state.outfitPreviewUrl || state.processedOutfitUrl) ? 'var(--primary-color)' : undefined),
                        boxShadow: activeMediaTab === 'outfit' ? '0 0 0 2px var(--primary-color)' : undefined
                      }}
                    >
                      {state.processedOutfitUrl ? (
                        <img src={state.processedOutfitUrl} className="w-full h-full object-cover rounded-xl" alt="processed outfit" />
                      ) : state.outfitPreviewUrl ? (
                        <img src={state.outfitPreviewUrl} className="w-full h-full object-cover rounded-xl" alt="outfit preview" />
                      ) : (
                        <Shirt className="w-4.5 h-4.5 text-slate-400 group-hover:text-slate-600 transition-colors" />
                      )}
                      {(state.outfitPreviewUrl || state.processedOutfitUrl) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeOutfitFile(e);
                          }}
                          className="absolute -top-1.5 -right-1.5 w-4.5 h-4.5 bg-red-500 hover:bg-red-600 text-white rounded-full flex items-center justify-center shadow-md active:scale-90 transition-all z-10 border border-white"
                          title="Xóa ảnh"
                        >
                          <span className="leading-none text-[10px] font-bold">×</span>
                        </button>
                      )}
                    </div>
                    {/* UNDER-LABEL: XÓA NỀN (OR ACTIVE TACH NEN TIEU CHI) */}
                    <div className="h-4 flex items-center justify-center mt-1">
                      {state.outfitPreviewUrl ? (
                        <button
                          type="button"
                          disabled={state.isExtractingOutfit}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleExtractOutfit();
                          }}
                          className={`text-[8px] font-extrabold uppercase tracking-widest transition-colors hover:underline ${state.processedOutfitUrl ? 'text-green-600' : 'hover:opacity-90'}`}
                          style={state.processedOutfitUrl ? {} : { color: 'var(--primary-color)' }}
                          title="Nhấp để xóa nền ảnh trang phục"
                        >
                          {state.isExtractingOutfit ? "ĐANG XÓA..." : state.processedOutfitUrl ? "XÓA NỀN" : "XÓA NỀN"}
                        </button>
                      ) : (
                        <span className="text-[8px] text-slate-400 font-extrabold uppercase tracking-widest">Xóa nền</span>
                      )}
                    </div>
                  </div>

                  {/* PRODUCT REF BUTTON */}
                  <div className="relative flex flex-col items-center">
                    <div
                      onClick={() => {
                        setActiveMediaTab('product');
                        productInputRef.current?.click();
                      }}
                      onPaste={handlePasteProductImage}
                      tabIndex={0}
                      title="Tài sản sản phẩm (Click để chọn hoặc Ctrl+V để dán)"
                      className={`group relative w-12 h-12 rounded-xl border flex items-center justify-center transition-all duration-200 active:scale-95 cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-500/40 ${activeMediaTab === 'product' ? 'border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-50/10' : state.productPreviewUrls.length > 0 ? 'border-solid border-emerald-400 bg-emerald-50/10 shadow-sm' : 'border-dashed border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50 text-slate-400'}`}
                    >
                      {state.productPreviewUrls.length > 0 ? (
                        <img src={state.productPreviewUrls[state.productPreviewUrls.length - 1]} className="w-full h-full object-cover rounded-xl" alt="product preview" />
                      ) : (
                        <ShoppingBag className="w-4.5 h-4.5 text-slate-400 group-hover:text-slate-600 transition-colors" />
                      )}
                      {state.productPreviewUrls.length > 0 && (
                        <>
                          <span className="absolute -top-1.5 -right-1.5 px-1 py-0.5 text-[8px] font-black bg-emerald-500 text-white rounded-md border border-white shadow-sm z-10">
                            {state.productPreviewUrls.length}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setState((prev: any) => ({ ...prev, productFiles: [], productPreviewUrls: [] }));
                              if (productInputRef.current) productInputRef.current.value = "";
                            }}
                            className="absolute -bottom-1 -right-1 w-4 h-4 bg-red-500 hover:bg-red-600 text-white rounded-full flex items-center justify-center shadow-md active:scale-90 transition-all z-10 border border-white"
                            title="Xóa tất cả ảnh sản phẩm"
                          >
                            <span className="leading-none text-[8px] font-bold">×</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* SLIDERS / SETTINGS CONFIG ICON (Solid look with blue dot indicator) */}
                  <div className="relative flex flex-col items-center">
                    <button
                      type="button"
                      title="Cấu hình / Cài đặt"
                      onClick={() => {
                        setActiveMediaTab(prev => prev === 'settings' ? null : 'settings');
                      }}
                      className={`group relative w-12 h-12 rounded-xl border flex items-center justify-center transition-all duration-200 active:scale-95 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)]/40 ${activeMediaTab === 'settings' ? 'border-solid ring-2 bg-slate-50/10' : 'border-slate-200 bg-slate-50/50 hover:bg-slate-100/50 text-slate-500'}`}
                      style={activeMediaTab === 'settings' ? { borderColor: 'var(--primary-color)', color: 'var(--primary-color)', boxShadow: '0 0 0 2px var(--primary-color)' } : {}}
                    >
                      <Sliders className="w-4.5 h-4.5 transition-colors" />
                      <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ backgroundColor: 'var(--primary-color)' }}></span>
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5" style={{ backgroundColor: 'var(--primary-color)' }}></span>
                      </span>
                    </button>
                  </div>

                  {/* ACTION: CREATE SCRIPT */}
                  <button 
                    onClick={handleGenerate} 
                    disabled={state.isGeneratingScript} 
                    className="flex-1 flex items-center justify-center gap-2 text-white font-black h-12 px-6 rounded-xl shadow-xl active:scale-[0.98] transition-all duration-200 uppercase tracking-widest text-xs whitespace-nowrap select-none hover:opacity-90"
                    style={{ backgroundColor: 'var(--primary-color)', color: '#ffffff' }}
                  >
                    <Zap className="w-4 h-4 text-white fill-white" />
                    {state.isGeneratingScript ? "ĐANG TẠO..." : "TẠO KỊCH BẢN"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* HIDDEN FILE INPUT RESIDENCES (STRENGTHENING COMPAT) */}
        <input type="file" ref={faceInputRef} onChange={handleFaceFileChange} className="hidden" accept="image/*" />
        <input type="file" ref={outfitInputRef} onChange={handleOutfitFileChange} className="hidden" accept="image/*" />
        <input type="file" ref={backgroundInputRef} onChange={handleBackgroundFileChange} className="hidden" accept="image/*" />
        <input type="file" multiple ref={productInputRef} onChange={handleProductFilesChange} className="hidden" accept="image/*" />

        {/* INTERACTIVE MEDIA AND EXPERIMENT DESK WORKSPACE */}
        {activeMediaTab === 'settings' && (
          <div 
            className="mt-6 p-5 sm:p-6 bg-slate-50/70 rounded-2xl border border-slate-200/80 space-y-5 animate-fadeIn"
          >
            {/* PANEL HEADER */}
            <div className="flex items-center justify-between border-b border-slate-200/50 pb-3">
              <h4 className="text-xs font-black uppercase tracking-widest text-[#113165] flex items-center gap-2">
                <Sliders className="w-4.5 h-4.5" style={{ color: 'var(--primary-color)' }} /> CẤU HÌNH PHONG CÁCH & TỶ LỆ (STYLE CONFIG)
              </h4>
              <button 
                type="button"
                onClick={() => setActiveMediaTab(null)}
                className="text-slate-500 hover:text-slate-800 text-xs uppercase font-extrabold px-3 py-1.5 rounded-xl bg-white border border-slate-200 shadow-sm transition-all hover:bg-slate-50 flex items-center gap-1 active:scale-95"
              >
                Đóng ×
              </button>
            </div>

            {/* PANEL WORKSPACE CONTENT CELL */}
            <div className="space-y-5 select-text">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-2">
                {/* LIFESTYLE THEME STYLE */}
                <div className="space-y-2">
                  <label className="block text-slate-500 text-[10px] font-bold tracking-wider uppercase">Phong cách mô phỏng ảnh (Lifestyle Art Style)</label>
                  <div className="flex bg-slate-100 p-1 border border-slate-200 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setState(p => ({ ...p, imageStyle: 'Realistic' }))}
                      className={`flex-1 py-3 text-[10px] font-extrabold uppercase rounded-lg transition-all ${state.imageStyle === 'Realistic' ? 'text-white shadow-md' : 'text-slate-500 hover:text-slate-800'}`}
                      style={state.imageStyle === 'Realistic' ? { backgroundColor: 'var(--primary-color)' } : {}}
                    >
                      Chân thực
                    </button>
                    <button
                      type="button"
                      onClick={() => setState(p => ({ ...p, imageStyle: '3D' }))}
                      className={`flex-1 py-3 text-[10px] font-extrabold uppercase rounded-lg transition-all ${state.imageStyle === '3D' ? 'text-white shadow-md' : 'text-slate-500 hover:text-slate-800'}`}
                      style={state.imageStyle === '3D' ? { backgroundColor: 'var(--primary-color)' } : {}}
                    >
                      3D hoạt hình
                    </button>
                  </div>
                </div>

                {/* IMAGES ASPECT RATIO SELECTORS */}
                <div className="space-y-2">
                  <label className="block text-slate-500 text-[10px] font-bold tracking-wider uppercase">Tỷ lệ khung hình kịch bản (Aspect Ratios)</label>
                  <div className="grid grid-cols-5 gap-2">
                    {ASPECT_RATIO_OPTIONS.map((opt) => (
                      <button
                        type="button"
                        key={opt.value}
                        onClick={() => setState(p => ({ ...p, aspectRatio: opt.value }))}
                        className={`py-3 text-[9px] font-black uppercase rounded-lg border transition-all ${state.aspectRatio === opt.value ? 'text-white border-transparent shadow-lg' : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300 hover:text-slate-800'}`}
                        style={state.aspectRatio === opt.value ? { backgroundColor: 'var(--primary-color)' } : {}}
                      >
                        {opt.label.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* PANEL FOOTER BAR */}
            <div className="border-t border-slate-200/30 pt-4 flex flex-col sm:flex-row items-center justify-between gap-3 bg-transparent">
              <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider text-center sm:text-left">
                💡 Bạn có thể dán ảnh trực tiếp bằng Clipboard (Ctrl+V)
              </div>
              <button
                type="button"
                onClick={() => setActiveMediaTab(null)}
                className="w-full sm:w-auto text-white font-extrabold uppercase tracking-widest text-[10px] py-1.5 px-5 rounded-xl transition-all shadow-md active:scale-95 hover:opacity-90"
                style={{ backgroundColor: 'var(--primary-color)' }}
              >
                Xác nhận & Cấu hình xong ✓
              </button>
            </div>
          </div>
        )}
      </div>

      {state.script && (
        <div className="space-y-8 pb-32">
          <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 shadow-sm">
            <h3 className="text-sm font-black text-white uppercase tracking-tight">KẾT QUẢ CHIẾN DỊCH (LIFESTYLE MODE - CLONE)</h3>
            <p className={`text-[10px] font-bold text-slate-400 uppercase tracking-widest`}>
              Đã tạo xong {currentSceneCount} cảnh ({currentSceneCount * 8}s) • Style: {state.imageStyle === 'Realistic' ? 'Chân thực' : '3D Animation'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-6">
            {Array.from({ length: currentSceneCount }, (_, i) => `v${i + 1}`).map((key, idx) => (
              <div key={key} className="space-y-4">
                <ScriptSection
                  title={`Phần ${idx + 1}`}
                  content={state.script[key]}
                  color={theme.colors.primaryBorder}
                  onChange={(val) => setState(p => ({ ...p, script: { ...p.script, [key]: val } }))}
                  onRegenerate={() => handleRegenerateScriptPart(key)}
                  isRegenerating={state.isRegeneratingPart[key]}
                  minChars={160}
                  maxChars={180}
                />
                <ImageCard
                  label={`Cảnh ${idx + 1}`}
                  imageData={state.images[key]}
                  videoPrompt={state.videoPrompts[key]}
                  onGeneratePrompt={() => handleGeneratePromptForKey(key)}
                  onRegenerate={() => handleGenImageForKey(key)}
                  onTranslate={() => { }}
                  onUpload={(file) => handleUploadImageForKey(key, file)}
                  onDelete={() => handleDeleteImageForKey(key)}
                  aspectRatio={state.aspectRatio}
                  format={state.images[key]?.format || ''}
                  onFormatChange={(val) => setState(p => ({ ...p, images: { ...p.images, [key]: { ...p.images[key], format: val } } }))}
                  shot={state.images[key]?.shot || ''}
                  onShotChange={(val) => setState(p => ({ ...p, images: { ...p.images, [key]: { ...p.images[key], shot: val } } }))}
                  pose={state.images[key]?.pose || ''}
                  onPoseChange={(val) => setState(p => ({ ...p, images: { ...p.images, [key]: { ...p.images[key], pose: val } } }))}
                  customPrompt={state.images[key]?.customPrompt || ''}
                  onCustomPromptChange={(val) => setState(p => ({ ...p, images: { ...p.images, [key]: { ...p.images[key], customPrompt: val } } }))}
                  imagePrompt={state.imagePrompts?.[key]}
                  onGenerateImagePrompt={() => handleGenerateImagePromptForKey(key)}
                  onApplyToAll={() => handleApplyVisualSettingsToAll(key)}
                />
              </div>
            ))}
          </div>

          <div className="flex flex-col items-center gap-12 py-12">
            <div className="flex flex-col md:flex-row gap-4 w-full justify-center px-4">
              <button
                onClick={handleBulkImage}
                className="w-full md:w-auto px-8 py-4 text-white font-black rounded-2xl shadow-2xl hover:scale-105 active:scale-95 transition-all text-sm flex items-center justify-center gap-3 uppercase tracking-widest"
                style={{ backgroundColor: 'var(--primary-color)' }}
              >
                Vẽ tất cả ảnh
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" clipRule="evenodd" /></svg>
              </button>
              <button
                onClick={handleBulkImagePrompt}
                className="w-full md:w-auto px-8 py-4 text-white font-black rounded-2xl shadow-xl hover:scale-105 active:scale-95 transition-all text-sm flex items-center justify-center gap-3 uppercase tracking-widest"
                style={{ backgroundColor: 'var(--primary-color)' }}
              >
                Tạo tất cả Prompt ảnh
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
              </button>
              <button
                onClick={handleBulkPrompt}
                className="w-full md:w-auto px-8 py-4 text-white font-black rounded-2xl shadow-xl hover:scale-105 active:scale-95 transition-all text-sm flex items-center justify-center gap-3 uppercase tracking-widest"
                style={{ backgroundColor: 'var(--primary-color)' }}
              >
                Tạo tất cả Prompt video
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><path d="M13 10V3L4 14H11V21L20 10H13Z" /></svg>
              </button>
            </div>

            {hasGeneratedItems && (
              <div className="flex flex-col md:flex-row items-center justify-center gap-4 border-t border-slate-200 w-full pt-12">
                <button
                  onClick={downloadAllImages}
                  className="w-full md:w-auto px-8 py-5 text-white font-black rounded-2xl shadow-xl transition-all active:scale-[0.98] flex items-center justify-center gap-3 uppercase tracking-widest text-sm"
                  style={{ backgroundColor: 'var(--primary-color)' }}
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                  Tải Ảnh (ZIP)
                </button>
                <button
                  onClick={downloadAllImagePrompts}
                  className="w-full md:w-auto px-8 py-5 text-white font-black rounded-2xl shadow-xl transition-all active:scale-[0.98] flex items-center justify-center gap-3 uppercase tracking-widest text-sm"
                  style={{ backgroundColor: 'var(--primary-color)' }}
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                  Tải Prompt Ảnh (.txt)
                </button>
                <button
                  onClick={downloadAllPrompts}
                  className="w-full md:w-auto px-8 py-5 text-white font-black rounded-2xl shadow-xl transition-all active:scale-[0.98] flex items-center justify-center gap-3 uppercase tracking-widest text-sm"
                  style={{ backgroundColor: 'var(--primary-color)' }}
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1.01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                  Tải Video Prompt (.txt)
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {lightboxUrl && (
        <div 
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 bg-slate-950/90 flex flex-col items-center justify-center z-[99999] p-4 cursor-zoom-out animate-fadeIn select-none"
        >
          <div className="absolute top-4 right-4 flex items-center gap-2">
            <button
              onClick={() => setLightboxUrl(null)}
              className="bg-white/10 hover:bg-white/20 active:scale-95 text-white py-2 px-4 rounded-xl text-xs font-black uppercase transition-all tracking-wider"
            >
              Đóng ×
            </button>
          </div>
          <div 
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[85vh] bg-white rounded-2xl overflow-hidden p-2.5 shadow-2xl animate-scaleIn flex flex-col items-center justify-center"
          >
            <img src={lightboxUrl} className="max-w-full max-h-[75vh] object-contain rounded-lg" alt="zoomed preview" />
            <div className="mt-3.5 flex gap-2.5 items-center justify-center w-full px-4 pb-1">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-widest truncate max-w-xs sm:max-w-md">Xem trước chất lượng cao</span>
              <a 
                href={lightboxUrl}
                download="preview_image.png"
                onClick={(e) => e.stopPropagation()}
                className="text-[10px] text-white font-extrabold py-1.5 px-3.5 rounded-lg uppercase tracking-wide transition-colors flex items-center gap-1.5 shadow-md hover:opacity-90"
                style={{ backgroundColor: 'var(--primary-color)' }}
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 16v1a2 2 0 002 2h12a2 2 0 002-2v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                Tải xuống
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default KocReviewModule;