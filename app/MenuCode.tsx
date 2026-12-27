import { useId, useRef, useState } from "react";
import type { Palette } from "./palettes";

type Settings = {
  columns: number;
  size: number;
  palette: Palette;
  followScroll: boolean;
};

export function usage({ columns, size, palette, followScroll }: Settings) {
  return `import ArrowMenu from "./ArrowMenu";

const items = [
  { label: "Projects", href: "/projects" },
  { label: "About", href: "/about" },
];

export default function Example() {
  return (
    <ArrowMenu
      items={items}${followScroll ? "\n      followScroll" : ""}
      columns={${columns}}
      imageScale={${size / 100}}
      rippleColors={${JSON.stringify(palette.colors)}}
      style={{ height: 400 }}
    />
  );
}
`;
}

export default function MenuCode(settings: Settings) {
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const title = useId();
  const [source, setSource] = useState("");
  const [failed, setFailed] = useState(false);
  const [example, setExample] = useState(false);
  const [message, setMessage] = useState("");
  const code = example ? usage(settings) : source;

  async function loadSource() {
    setFailed(false);
    try {
      const response = await fetch("/ArrowMenu.tsx");
      if (!response.ok) throw new Error("Source unavailable");
      const text = await response.text();
      if (!text.includes("export default ArrowMenu"))
        throw new Error("Invalid source");
      setSource(text);
    } catch {
      setFailed(true);
    }
  }

  function showExample(next: boolean) {
    setMessage("");
    setExample(next);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setMessage("복사했어요.");
    } catch {
      field.current?.focus();
      field.current?.select();
      setMessage("선택한 코드를 직접 복사해 주세요.");
    }
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        className="h-11 px-1 text-sm underline underline-offset-4"
        onClick={() => {
          showExample(false);
          dialog.current?.showModal();
          if (!source) void loadSource();
        }}
      >
        코드 보기
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={title}
        className="menu-code"
        onClose={() => trigger.current?.focus({ preventScroll: true })}
      >
        <header className="flex items-center justify-between">
          <strong id={title}>Arrow Menu 코드</strong>
          <button
            type="button"
            className="h-11"
            onClick={() => dialog.current?.close()}
          >
            닫기
          </button>
        </header>
        <div className="flex gap-5 border-b border-neutral-700">
          {["컴포넌트", "사용 예시"].map((name, index) => (
            <button
              key={name}
              type="button"
              className="h-11 text-neutral-400 aria-pressed:border-b-2 aria-pressed:border-white aria-pressed:text-white"
              aria-pressed={example === (index === 1)}
              onClick={() => showExample(index === 1)}
            >
              {name}
            </button>
          ))}
        </div>
        <p className="my-3 break-keep text-sm leading-relaxed">
          {example
            ? "현재 설정을 반영했어요. 같은 폴더에 Example.tsx로 저장하고 링크를 바꾸세요."
            : "React 프로젝트에 ArrowMenu.tsx로 저장하세요. 기본 화살표와 스타일이 들어 있어요."}
        </p>
        {!example && failed ? (
          <p role="alert" className="py-3">
            코드를 불러오지 못했어요.{" "}
            <button type="button" className="underline" onClick={loadSource}>
              다시 시도
            </button>
          </p>
        ) : (
          <textarea
            ref={field}
            key={example ? "usage" : "source"}
            className="block w-full resize-none border border-neutral-600 bg-neutral-950 p-3 font-mono text-sm leading-relaxed"
            aria-label={example ? "사용 예시 코드" : "컴포넌트 코드"}
            readOnly
            wrap="off"
            spellCheck={false}
            value={code}
            placeholder="불러오는 중…"
          />
        )}
        <div className="mt-3 flex items-center justify-between">
          <a
            href={
              code
                ? "data:text/plain;charset=utf-8," + encodeURIComponent(code)
                : undefined
            }
            download={example ? "Example.tsx" : "ArrowMenu.tsx"}
            aria-disabled={!code}
            className="flex h-11 items-center text-sm underline underline-offset-4 aria-disabled:opacity-50"
          >
            파일 저장
          </a>
          <button
            type="button"
            disabled={!code}
            className="h-11 bg-white px-5 font-semibold text-black disabled:opacity-50"
            onClick={copy}
          >
            코드 복사
          </button>
        </div>
        <p role="status" className="mt-1 min-h-5 text-right text-sm">
          {message}
        </p>
      </dialog>
    </>
  );
}
