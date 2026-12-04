# 모아주문

최소 수량이 모여야 만드는 물건의 선주문을 USDC로 모으고, 미달 환불과 단가 차액을 구매자가 직접 찾는 공동주문 도구

지갑 없이 공동주문 결과를 확인하려면 [라이브 장부](https://crypto-mma.github.io/moajumun/)를 여세요. [시연 영상](https://youtu.be/r58C_Qwjqp4)에서는 주문부터 환불까지 볼 수 있습니다.

첫 사례는 솔라나 기기입니다. 최소 10대, 최초 단가 100 USDC입니다. **20대가 되면** 단가는 80 USDC로 내려갑니다. 한 대를 먼저 주문한 구매자는 차액 20 USDC를 찾습니다. 9대에서 마감되면 구매자가 판매사 서명 없이 900 USDC 전액을 돌려받습니다.

[진행 중 회차](docs/screens/dispenser/open-1280.png) · [시험 지갑 수령 안내 예시](docs/screens/dispenser/offer-390.png) · [지난 회차 장부](docs/screens/dispenser/past-1280.png)

### 지갑 없이 검증하기

Solana **devnet**에서 실행했습니다. 메인넷에는 배포하지 않았으며 시험용 USDC는 직접 발행한 소수 6자리 SPL 토큰입니다. 프로그램 주소는 `EqJRw5mguNpCxjFeMr82nWVXfTUkKmR9Usu7UgHzAsPc`입니다. [프로그램 계정](https://explorer.solana.com/address/EqJRw5mguNpCxjFeMr82nWVXfTUkKmR9Usu7UgHzAsPc?cluster=devnet)

| 검증할 내용 | Devnet Explorer |
|---|---|
| 20번째 예치 · 성사 금고 2,000 USDC | [예치 거래](https://explorer.solana.com/tx/3fKJqF1B8nQvFq2cm8YZoMeckWMxwcXUrM525hbiXXFktvvoZXXqygC3GsCULnq7J8pjTP6s3iZvp5tpJGyS721e?cluster=devnet) |
| 정산 · 판매사 1,584 / 수수료 16 / 금고에 남은 차액 400 | [정산 거래](https://explorer.solana.com/tx/3i3vwT2UsNzGyjReMvpDo185xDfVCY1qRTxMmDHHEmeEQWPGec7wSTztKpYKQMP91iCqprMX3ztsxUf44Fp6YHhu?cluster=devnet) |
| 첫 구매자의 20 USDC 차액 수령 | [차액 청구 거래](https://explorer.solana.com/tx/3V9G5wdbLMWE536M9mKWtebsyQ2a3NLnrKprGi5St4sS7p4siRBydsooCJ7c1FZoRD46FNdqFGfpwUhozS4TouZ6?cluster=devnet) |
| 9대 미달 · 구매자 단독 서명으로 900 USDC 반환 | [환불 거래](https://explorer.solana.com/tx/2FXDZEaxobshi8UYe89cEwK4QS5GKCzbRdWoQQ2ave2MmWB1XRwGMXnvpcKfXfcwuoGwPBt8s1oYDK8LHmaRyqZp?cluster=devnet) |

[배포 서명과 전체 거래별 잔액](docs/devnet-run.md)

## 장부를 내 컴퓨터에서 열기

저장소 루트에서 Node.js 22, npm, Python 3으로 실행합니다. 빌드할 때 devnet에서 이번 회차와 지난 두 회차를 읽고, 브라우저에서 다시 조회합니다. 지갑 없이 지난 회차의 장부 금액을 눌러 Explorer 증빙을 확인할 수 있습니다. RPC 응답이 지연되면 마지막으로 확인한 금액과 슬롯을 표시합니다.

```sh
npm ci --no-audit --no-fund
npm run build:live
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist/live
```

[로컬 장부 열기](http://127.0.0.1:4173/). 서버는 Ctrl+C로 종료합니다.

**이번 회차**에서 솔라나 기기의 모인 수량, 지금 단가와 남은 기간을 확인할 수 있습니다. 대당 예치금은 100 시험 USDC이고 최소 수량은 10대입니다. 20대부터 단가는 80 USDC이며, 최대 50대까지 주문을 받습니다. 마감은 **2026-12-21 18:00 KST**입니다. [진행 중 회차 `G25HJQ66XgfMU9AeMLFbb8v2t9EJUNfaNCRa1zLof6LC` 확인](https://explorer.solana.com/address/G25HJQ66XgfMU9AeMLFbb8v2t9EJUNfaNCRa1zLof6LC?cluster=devnet)

Phantom을 devnet으로 바꾸고 **100 USDC 주문하기**를 누르세요. 시험용 USDC가 부족하면 **시험용 USDC 받기**에서 지갑당 한 번 100 USDC를 받을 수 있습니다. 수령 거래가 확인되면 **100 USDC 주문하기**를 다시 눌러 1대를 주문합니다. 수령과 주문은 지갑에서 각각 서명합니다.

새 지갑에는 두 거래 수수료와 계정 임대 예치금 등을 합쳐 약 **0.002 devnet SOL**이 필요합니다. SOL이 부족하면 화면의 **devnet SOL 받기** 링크에서 직접 받을 수 있습니다. **내 주문 보기**에서 주문 수량과 예치액을 확인하고, 마감 뒤 환불이나 차액을 청구할 수 있습니다. [지급 프로그램과 수령 거래](docs/dispenser.md)

상한 50대가 차면 첫 화면에 **수량이 다 찼습니다**가 표시됩니다. 마감 뒤에는 같은 판매사·같은 시험용 USDC의 열린 회차 중 번호가 가장 큰 회차를 표시하고, 열린 회차가 없으면 **지난 회차 보기**를 표시합니다.

**지난 회차**에는 1회차(20대 성사)와 2회차(9대 미달)의 결과, 장부, devnet 거래 15건이 있습니다. 1회차는 판매사에 1,584 USDC, 수수료로 16 USDC를 지급했고 구매자들은 차액 400 USDC를 찾았습니다. 2회차 구매자는 900 USDC 전액을 돌려받았습니다. 두 회차의 금고 잔액은 각각 0 USDC입니다.

### 사이트 없이 내 차액이나 환불 받기

Node.js 22에서 `npm ci --no-audit --no-fund`를 실행한 뒤, 아래에서 해당하는 명령 하나를 사용하세요. `ROUND`에는 판매사가 안내한 본인 주문의 회차 주소를, `BUYER_KEY`에는 그 주문을 예치한 **본인 시험 지갑**의 로컬 Solana JSON 키 파일 경로를 넣습니다. 키 파일은 자기 기기에 보관합니다.

```sh
ROUND='본인 주문의 devnet 회차 주소'
BUYER_KEY='keys/본인의-시험용-구매자.json'

# 마감 때 최소 수량 미달이면 전액 환불
node scripts/buyer-payout.mjs refund "$ROUND" "$BUYER_KEY"
# 성사 회차가 정산됐으면 차액 청구
node scripts/buyer-payout.mjs claim "$ROUND" "$BUYER_KEY"
```

스크립트는 구매자 본인 명의의 토큰 계정으로 지급하고 확인된 거래 링크를 출력합니다. 구매자만 서명하고 devnet SOL로 거래 수수료를 냅니다. 수취 토큰 계정이 사라졌으면 같은 거래에서 다시 만들며 구매자가 계정 임대료도 부담합니다. 이미 수령한 주문은 다시 지급받을 수 없습니다.

별도 녹화 회차에서 두 명령을 실제 실행했습니다. Devnet 확정 거래에서 차액 20 USDC와 환불 900 USDC가 각 구매자에게 입금됐으며, 각각 서명자가 해당 구매자 한 명입니다. [구매자 단독 차액 청구](https://explorer.solana.com/tx/3d525egNyCSR9jrRL7C1JAnL66FYvBsCC26vi3vdNUFsXH4Sa7U8WpDTBJW4Wa1ZJxxqpKPz6D1JCMvBzoMXGATm?cluster=devnet) · [구매자 단독 미달 환불](https://explorer.solana.com/tx/3aGRTKmSQth7jpmmY5MPwGzi8Gdd8dLwF6FrBZdi1Noh4DmULJA7ZrkbWtnWGx9o7nRz8soqTK16UmJitWPmu6cA?cluster=devnet)

## 프로그램 빌드와 테스트

Apple Silicon macOS 또는 x86-64 Linux에서 Node.js 22, npm, rustup, Bash, curl, tar, shasum 및 C/C++ 빌드 도구를 준비합니다. macOS에서는 Xcode Command Line Tools가 필요합니다. 설치 스크립트가 Solana CLI 2.3.13과 Anchor 0.32.1의 릴리스 체크섬을 확인합니다. 첫 빌드에는 SBF 도구와 Rust 의존성을 내려받을 인터넷 연결이 필요합니다.

```sh
bash scripts/install-tools.sh
export PATH="$HOME/.local/share/group-order-tools/agave-2.3.13-anchor-0.32.1/bin:$PATH"
rustup toolchain install 1.89.0 --profile minimal
export RUSTUP_TOOLCHAIN=1.89.0
npm ci --no-audit --no-fund
node scripts/prepare-keys.mjs
anchor build
npm test
cargo test --locked -p group-order --lib
```

프로그램 테스트 14개는 LiteSVM에서 실제 SBF 프로그램을 실행해 예치·마감 경계·권한·정산·중복 청구를 확인합니다. Rust 단위 테스트 2개는 프로그램 ID와 수수료 계산의 반올림·오버플로 경계를 확인합니다. 테스트 키와 빌드 산출물은 로컬에서 생성됩니다.

## 공동주문을 로컬에서 직접 실행하기

위 프로그램 빌드 후 터미널 하나에서 `npm run validator`를 실행합니다. 다른 터미널에서 `npm run dev`를 실행하고 [로컬 시연 화면](http://127.0.0.1:3000/)에서 **새 시연 시작**을 누릅니다. 마감 전 19대에서 **주문 한 건 넣기**를 누르면 단가는 100에서 80으로, 첫 구매자의 예상 차액은 0에서 20으로 바뀝니다. 마감 뒤 정산·차액 청구·미달 반환을 실행할 수 있습니다. 같은 시나리오를 명령줄에서 실행하려면 validator를 켜 둔 상태에서 `npm run demo`를 사용합니다.

| 회차 | 예치 | 판매사 | 수수료 | 구매자 차액 | 미달 환불 | 최종 금고 |
|---|---:|---:|---:|---:|---:|---:|
| 20대 성사 | 2,000 | 1,584 | 16 | 400 | 0 | 0 |
| 9대 미달 | 900 | 0 | 0 | 0 | 900 | 0 |

## GitHub Pages에서 장부 실행

저장소 설정의 **Settings → Pages → Build and deployment → Source → GitHub Actions**를 선택합니다. `main`에 push하거나 **Actions → Publish devnet ledger → Run workflow**를 실행하면 Node 22로 빌드한 `dist/live`만 Pages에 배포합니다. 실행이 끝나면 **Settings → Pages → Visit site**에서 공개 장부를 엽니다. 지갑 키와 별도 API 키는 필요하지 않습니다. 로컬 거래에 서명하는 Next.js API는 컴퓨터 안에서만 실행합니다. [GitHub Pages 공식 설명](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## 한계와 권한

- 이 프로그램은 devnet에서 자체 발행한 시험용 USDC를 사용합니다. 메인넷에는 배포하지 않았습니다.
- 배송은 판매사 책임입니다. 프로그램은 미배송 분쟁을 처리하지 않으며, 판매사가 자기 돈으로 수량을 채우는 일을 막지 않습니다.
- 회차를 연 뒤 가격 구간·마감·수수료는 변경할 수 없습니다. 현재 프로그램의 upgrade authority는 `nWokexqmrojGPrb7DS7mao7h3kMNHD5gAo5xQpbv6KR`이며 해당 키 보유자는 프로그램을 업그레이드할 수 있습니다.

Copyright (c) 2026 WON. [MIT 라이선스](LICENSE)를 적용합니다.
