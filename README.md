# Arrow UI

마우스를 움직이거나 화면을 터치하면 화살표가 그 지점을 향합니다. 가까운 화살표는 선명하고 멀어질수록 흐려집니다.

데모에서는 파일 선택 영역 아래부터 화면 끝까지 화살표가 20열로 늘어섭니다. 휴대폰을 돌리거나 브라우저 주소창이 접히면 남은 높이에 맞춰 행 수를 조절합니다.

## 실행

```sh
npm ci
npm run dev
```

[로컬 데모](http://localhost:3000)에서 화살표 하나의 바로 위를 좌우로 가로질러 보세요. 화살표가 한 바퀴 돌지 않고 짧은 방향으로 따라옵니다. 휴대폰에서는 화면을 한 번 누르거나 손가락으로 드래그해 보세요.

**Custom**을 누르면 기기에 있는 이미지로 화살표를 바꿀 수 있습니다. 선택한 파일은 브라우저에서만 열고 서버에 보내지 않습니다. 파일을 열 수 없으면 이전 이미지를 유지합니다. 새로 고침하면 처음 이미지로 돌아갑니다.

## 컴포넌트 사용법

```tsx
import MultipleLookup from "../components/MultipleLookup";

export default function Home() {
  return (
    <main className="flex h-full w-full flex-col bg-black supports-[height:100dvh]:h-dvh">
      <MultipleLookup rowNumber="auto" colNumber={20} />
    </main>
  );
}
```

| 속성 | 타입 | 용도 |
| --- | --- | --- |
| `rowNumber` | `number` 또는 `"auto"` | 숫자로 행 수를 고정하거나 `"auto"`로 남은 높이를 채웁니다. |
| `colNumber` | `number` | 열 수를 지정합니다. |
| `initialImage` | `string` | 처음 표시할 이미지 경로입니다. 생략하면 `/arrow-ui.svg`를 사용합니다. |

자동으로 행 수를 조절하려면 위 예시처럼 부모 요소에 높이를 지정하고 `flex flex-col`을 적용하세요. 이미지 비율이 달라도 각 칸의 크기는 그대로 유지합니다.

다른 Next.js 프로젝트에서 사용하려면 [컴포넌트](components/MultipleLookup.tsx)와 [기본 화살표](public/arrow-ui.svg)를 복사하세요. 레이아웃은 Tailwind CSS를 사용하며 파일 선택 영역의 스타일은 [globals.css](app/globals.css)의 `.filebox`에 있습니다.

## 동작 원리

- 처음에는 화면 중앙을 향합니다. 이후에는 마우스, 펜 또는 첫 번째 손가락의 마지막 위치를 따라갑니다.
- 한 프레임에 여러 번 입력이 들어와도 `requestAnimationFrame`에서 마지막 좌표만 반영합니다. 움직일 때마다 React가 그리드 전체를 다시 렌더링하지 않습니다.
- 그리드의 위치는 화면을 갱신할 때마다 확인하고, 각 칸의 중심은 그리드 크기나 행·열 수가 바뀔 때 다시 측정합니다. 포인터에서 800px 이상 떨어진 화살표는 보이지 않습니다. 이 거리는 `FADE_DISTANCE`로 조절합니다.

## 검증

```sh
npm run lint
npm run build
npx playwright install chromium webkit
npm test
npm test -- --browser=webkit
```

Playwright가 테스트용 서버를 자동으로 실행합니다. 설치된 Google Chrome을 쓰려면 `PLAYWRIGHT_CHANNEL=chrome npm test`를 실행하세요. 연속 입력, 첫 터치와 두 번째 손가락, 회전 방향, 화면 크기 변경, 이미지 교체와 오류 복구를 검사합니다.

## 기여

버그를 발견하면 사용한 브라우저와 재현 방법을 이슈에 남겨 주세요. Pull Request도 환영합니다.
