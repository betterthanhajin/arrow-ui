"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import ArrowMenu, { type ArrowMenuItem, type RippleColors } from "./ArrowMenu";
export type { RippleColors } from "./ArrowMenu";

interface MultipleLookupProps {
  colNumber: number;
  rowNumber: number | "auto";
  initialImage?: string;
  imageScale?: number;
  controls?: ReactNode;
  followScroll?: boolean;
  menuItems?: readonly ArrowMenuItem[];
  rippleColors?: RippleColors;
}

export default function MultipleLookup({
  colNumber,
  rowNumber,
  initialImage,
  imageScale = 1,
  controls,
  followScroll,
  menuItems,
  rippleColors,
}: MultipleLookupProps) {
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadedImage, setUploadedImage] = useState<string>();
  const [uploadFailed, setUploadFailed] = useState(false);
  const image = uploadedImage || initialImage;
  useEffect(() => {
    return () => {
      if (uploadedImage) URL.revokeObjectURL(uploadedImage);
    };
  }, [uploadedImage]);

  function resetImage() {
    const input = fileInputRef.current;
    if (input) {
      // Clear the pending selection too, so a late decode cannot undo Reset.
      input.value = "";
      input.focus({ preventScroll: true });
    }
    setUploadedImage(undefined);
    setUploadFailed(false);
  }

  async function handleImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    // Verify one local URL before sharing it across all the cells.
    const url = URL.createObjectURL(file);
    const preview = new window.Image();
    preview.src = url;
    const isCurrent = () => input.isConnected && input.files?.[0] === file;
    try {
      await preview.decode();
    } catch {
      URL.revokeObjectURL(url);
      if (isCurrent()) {
        input.value = "";
        setUploadFailed(true);
      }
      return;
    }
    if (!isCurrent()) {
      URL.revokeObjectURL(url);
      return;
    }
    setUploadedImage(url);
    setUploadFailed(false);
  }

  return (
    <>
      <div className="image-interaction w-full shrink-0 p-4 sm:p-12">
        <div className="filebox flex justify-center items-center">
          <input
            className="upload-name w-full sm:w-auto"
            placeholder="이미지 파일 업로드"
            readOnly
            aria-label="이미지 선택 상태"
            value={uploadFailed ? "열 수 없어요" : image ? "파일 선택됨" : ""}
          />
          <label htmlFor={fileInputId} className="sm:mt-0 sm:ml-2">
            Custom
          </label>
          <input
            ref={fileInputRef}
            type="file"
            id={fileInputId}
            accept="image/*"
            onChange={handleImageUpload}
          />
          {uploadedImage && (
            <button
              type="button"
              onClick={resetImage}
              title="처음 이미지로 되돌리기"
            >
              Reset
            </button>
          )}
          {controls}
        </div>
      </div>
      <ArrowMenu
        items={menuItems}
        columns={colNumber}
        rows={rowNumber}
        image={image || "/arrow-ui.svg"}
        imageScale={imageScale}
        rippleColors={rippleColors ?? null}
        followScroll={followScroll}
        trackWindow
        newTab
        style={{ height: "100%", flex: rowNumber === "auto" ? 1 : undefined }}
      />
    </>
  );
}
