# Arrow UI

마우스를 움직이거나 화면을 터치하면 화살표가 그 지점을 향합니다. 가까운 화살표는 선명하고 멀어질수록 흐려집니다.

데모는 화살표 20열로 시작합니다. 휴대폰을 돌리거나 브라우저 주소창이 접히면 선택한 열 수를 유지하면서 남은 높이에 맞춰 행 수를 조절합니다.

## 실행

```sh
npm ci
npm run dev
```

[로컬 데모](http://localhost:3000)에서 그리드를 클릭하거나 터치해 보세요. 누른 곳부터 화살표가 살짝 커지며 바깥으로 밀려났다가 제자리로 돌아옵니다. 두 곳을 연달아 누르면 물결이 겹치는 모습을 볼 수 있습니다.

그리드 위에서 손가락이나 마우스를 누른 채 움직여 보세요. 화살표가 가리키는 방향이 바뀌고 지나간 자리에 선택한 팔레트의 색으로 잔상이 남습니다. 잔상은 0.5초에 걸쳐 사라집니다. 물결은 처음 누를 때만 생깁니다. 기기에서 동작 줄이기를 켜면 화살표만 움직입니다.

## Arrow Menu

화면 아래쪽의 **Projects**나 **About** 근처로 마우스를 옮기거나 손가락으로 드래그해 보세요. 가까운 메뉴가 흰색으로 바뀌고 주변 화살표가 그 항목을 가리킵니다. 멀리 있는 화살표는 계속 포인터를 따라갑니다. 키보드로는 Tab 키를 눌러 두 항목 사이를 이동할 수 있습니다.

그리드에서 드래그를 시작해 메뉴 위에서 손을 떼도 링크가 열리지 않습니다. 메뉴를 직접 누르거나 키보드로 선택한 뒤 Enter 키를 누르면 **Projects**는 [GitHub 저장소 목록](https://github.com/betterthanhajin?tab=repositories)을, **About**은 [이력서](https://better.md/)를 새 탭에서 엽니다.

화살표만 보고 싶다면 **Grid**에서 **Arrow Menu**의 체크를 해제하세요. 선택한 이미지와 팔레트, 화살표 크기와 밀도는 그대로 유지됩니다.

## 컬러 팔레트 선택

상단의 **Grid**를 열고 **컬러 팔레트**에서 색상표를 고른 뒤 그리드를 눌러 보세요. 선택한 색이 물결을 따라 퍼졌다가 0.5초에 걸쳐 사라집니다. 메뉴를 닫아도 **Grid** 버튼 아래의 색 띠로 현재 팔레트를 확인할 수 있습니다.

팔레트를 바꾸면 주소의 `palette` 값이 바뀝니다. 새로 고침하거나 주소를 공유해도 같은 팔레트가 열립니다. 선택한 이미지와 그리드 크기, 밀도는 주소에 포함되지 않습니다.

| 로컬 데모 | 색이 바뀌는 순서 |
| --- | --- |
| [무지개](http://localhost:3000/?palette=rainbow) (기본값) | 누를 때마다 시작 색이 바뀌고 드래그하면 무지개가 이어집니다. |
| [오로라](http://localhost:3000/?palette=dusk) | 분홍 → 보라 → 하늘색 |
| [노을](http://localhost:3000/?palette=sunset) | 노랑 → 주황 → 코랄 |
| [바다](http://localhost:3000/?palette=ocean) | 청록 → 파랑 → 보라 |

오로라, 노을, 바다에서는 손가락이 움직인 거리에 따라 세 가지 색이 차례로 이어집니다. 바다를 선택하고 길게 그으면 청록에서 파랑을 거쳐 보라로 바뀌었다가 다시 파랑과 청록으로 돌아옵니다. 팔레트를 바꾸면 이전 잔상은 사라집니다.

## 크기와 밀도 조절

**Grid**에서 두 슬라이더를 움직여 보세요.

- **크기**는 한 칸을 기준으로 화살표나 사진을 40%부터 140%까지 5%씩 조절합니다. 100%를 넘으면 그림이 옆 칸과 겹칠 수 있습니다.
- **밀도**는 한 줄에 표시할 그림 수를 8열부터 32열까지 2열씩 조절합니다. 열 수를 늘리면 각 칸이 작아집니다.

화면을 돌리거나 이미지를 교체해도 설정은 유지됩니다. **기본값**을 누르면 이미지와 팔레트는 그대로 두고 크기와 밀도만 100%, 20열로 되돌립니다. 설정창 밖을 누르거나 Esc 키를 누르면 창이 닫힙니다. 새로 고침하면 크기와 밀도는 기본값으로 돌아갑니다.

## 이미지 바꾸기

**Custom**을 누르면 기기에 있는 이미지로 화살표를 바꿀 수 있습니다. 선택한 파일은 브라우저에서만 열고 서버에 보내지 않습니다. 파일을 열 수 없으면 이전 이미지를 유지합니다.

이미지를 바꾸면 **Custom** 옆에 **Reset** 버튼이 나타납니다. 누르면 새로 고침 없이 기본 화살표로 돌아갑니다. `initialImage`를 지정했다면 그 이미지로 돌아갑니다. 같은 파일을 다시 선택할 수도 있습니다.

## 컴포넌트 사용법

```tsx
import MultipleLookup from "../components/MultipleLookup";

const menuItems = [
  { label: "Projects", href: "/projects" },
  { label: "About", href: "/about" },
];

export default function Home() {
  return (
    <main className="flex h-full w-full flex-col bg-black supports-[height:100dvh]:h-dvh">
      <MultipleLookup
        rowNumber="auto"
        colNumber={20}
        rippleColors="rainbow"
        menuItems={menuItems}
      />
    </main>
  );
}
```

| 속성 | 타입 | 용도 |
| --- | --- | --- |
| `rowNumber` | `number` 또는 `"auto"` | 숫자로 행 수를 고정하거나 `"auto"`로 남은 높이를 채웁니다. |
| `colNumber` | `number` | 열 수를 지정합니다. |
| `imageScale` | `number` | 각 칸에 표시할 이미지의 배율입니다. 기본값은 `1`입니다. |
| `controls` | `ReactNode` | 파일 선택 영역 오른쪽에 표시할 컨트롤입니다. 데모에서는 [GridControls](app/GridControls.tsx)를 사용합니다. |
| `menuItems` | `readonly ArrowMenuItem[]` | 표시할 이름(`label`)과 링크 주소(`href`)를 지정합니다. 생략하거나 빈 배열을 넘기면 메뉴가 나타나지 않습니다. |
| `initialImage` | `string` | 처음 표시할 이미지 경로입니다. 생략하면 `/arrow-ui.svg`를 사용합니다. |
| `rippleColors` | `[string, string, string]` 또는 `"rainbow"` | 물결과 드래그 잔상에 쓸 CSS 색상 세 개 또는 무지개 모드를 지정합니다. 생략하면 색상과 잔상 없이 물결만 표시합니다. |

자동으로 행 수를 조절하려면 위 예시처럼 부모 요소에 높이를 지정하고 `flex flex-col`을 적용하세요. 이미지 비율이 달라도 각 칸의 크기는 그대로 유지합니다.

다른 Next.js 프로젝트에서 사용하려면 [컴포넌트](components/MultipleLookup.tsx), [메뉴](components/ArrowMenu.tsx), [잔상을 그리는 모듈](components/dragTrail.ts), [기본 화살표](public/arrow-ui.svg)를 복사하세요. 레이아웃은 Tailwind CSS를 사용합니다. [globals.css](app/globals.css)에서 파일 선택 영역의 `.filebox`, 메뉴의 `.arrow-menu`, 색상 효과의 `.ripple-color` 스타일도 함께 복사하세요.

## 동작 원리

- 처음에는 화면 중앙을 향합니다. 이후에는 마우스, 펜 또는 첫 번째 손가락의 마지막 위치를 따라갑니다.
- 화살표의 방향은 `requestAnimationFrame`에서 마지막 좌표를 기준으로 계산합니다. 움직일 때마다 React가 그리드 전체를 다시 렌더링하지 않습니다.
- 잔상은 별도 캔버스에 그립니다. 이동 거리에 따라 색이 바뀌며, 빠르게 움직여도 선이 이어지도록 입력 좌표 사이를 채웁니다. 최근 0.5초 동안의 점을 최대 256개까지 보관합니다.
- 그리드를 누르면 각 칸까지의 거리에 따라 물결이 도착할 시각을 계산합니다. 한 칸에서 물결이 지나가는 시간은 280ms입니다. 연속으로 누르면 최근 물결 3개까지 함께 표시합니다.
- 그리드의 위치는 화면을 갱신할 때마다 확인하고, 각 칸의 중심은 그리드 크기나 행·열 수가 바뀔 때 다시 측정합니다. 포인터에서 800px 이상 떨어진 화살표는 보이지 않습니다. 이 거리는 `FADE_DISTANCE`로 조절합니다.

## 검증

```sh
npm run lint
npm run build
npx playwright install chromium webkit
npm test
npm test -- --browser=webkit
```

Playwright가 테스트용 서버를 자동으로 실행합니다. 설치된 Google Chrome을 쓰려면 `PLAYWRIGHT_CHANNEL=chrome npm test`를 실행하세요. 메뉴 주변의 화살표 방향과 키보드 조작, 포인터 추적, 물결과 드래그 잔상, 팔레트 선택과 링크, 동작 줄이기, 화면 회전, 크기와 밀도 조절, 이미지 교체와 오류 복구를 검사합니다.

## 기여

버그를 발견하면 사용한 브라우저와 재현 방법을 이슈에 남겨 주세요. Pull Request도 환영합니다.
