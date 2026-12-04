# 시험용 USDC 받기

솔라나 기기 주문 화면에서 수량을 1대로 두고 **100 USDC 주문하기**를 누르세요. 잔액이 부족하면 **시험용 USDC 받기**가 나타납니다. Phantom으로 수령에 서명하고, 확인 뒤 **100 USDC 주문하기**를 다시 누르면 예치 거래에 서명할 수 있습니다.

지급 프로그램은 이 시험 mint의 금고에서 지갑당 한 번 정해진 수량을 옮깁니다. 수령 기록은 지갑과 금고 설정 주소에서 유도한 프로그램 계정에 남습니다. 토큰 계정 생성, 수령 기록 생성, 토큰 지급이 한 거래에서 처리됩니다. 발행 키는 운영자의 로컬 지갑에 있으며, 방문자는 자기 지갑만으로 수령합니다. [지급 프로그램](https://explorer.solana.com/address/t5ApcCwWqK8YNeFi16A1b6gzvJWb9axJxdhshQd2av7?cluster=devnet) · [지급 금고](https://explorer.solana.com/address/8dJKWupAQ5LN3zdRzyEuiTh5iNsgcCcfp2GxBQqhP21c?cluster=devnet)

## 첫 수령과 1대 주문에 필요한 devnet SOL

2026-12-03 새 지갑 기준입니다. 화면은 지갑의 기존 계정과 devnet의 임대료·수수료를 조회해 수령 전 예상 필요액을 표시합니다.

| 용도 | SOL |
|---|---:|
| 구매자 토큰 계정 임대 예치금 | 0.000754475 |
| 지갑별 수령 기록 임대 예치금 | 0.000332175 |
| 첫 주문 계정 임대 예치금 | 0.000538175 |
| 수령·주문 서명 수수료 2건 | 0.000010000 |
| 주문 뒤 지갑에 남기는 최소 잔액 | 0.000329600 |
| **준비할 금액** | **0.001964425** |

새 지갑에는 약 0.002 devnet SOL을 준비하세요. 부족하면 화면의 **devnet SOL 받기** 링크에서 직접 받을 수 있습니다. 상한에 도달한 회차는 **수량이 다 찼습니다**로 표시되고 수령 버튼도 닫힙니다. 지급 횟수는 지갑 주소를 기준으로 세므로 한 사람이 여러 지갑으로 받을 수 있으며 수령한 지갑이 주문할 의무는 없습니다.

## Devnet 검증 기록

| 거래 | 확정된 결과 |
|---|---|
| [지급 프로그램 배포](https://explorer.solana.com/tx/5v3GxXvgHyA4cBpUKGNJbgdk3u7XsjCxtAnPRfK81zHkLwiCKYJkiMbuKU4rqQjf6o7TY9J88N3vcANZFjPzq1pK?cluster=devnet) | 지급 전용 SBPFv3 프로그램 82,992바이트 |
| [설정과 금고 충전](https://explorer.solana.com/tx/8MPAABjiGfVHUPRWWxmeWxNdcPveQHCgKoZ5zrzRV7bxtYut5GhVK4KhsAT5zTi5Pk4y7bCFCnnYgtFqBSaJTiw?cluster=devnet) | 지갑당 100 시험 USDC, 최초 충전 3,900 USDC |
| [검증 지갑에 SOL 전송](https://explorer.solana.com/tx/B2kPCLE9FjH65Mge1refnhTxRUwUqQEpBTKaqQfPzSZBSuEA54HqqaTaLBF7mWg1U3sch6BzZEBPc9PJyPkXE3e?cluster=devnet) | 수령과 지갑 최소 잔액에 필요한 0.001421250 SOL |
| [검증 지갑의 첫 수령](https://explorer.solana.com/tx/3E1BHnsMBSRoEqKUJp43aiCiDmVVRUJYq6fGrWXCrANuBj6rXaFxSKzEEDa7DXH7GXkyLLDLLiW8cuL8D6wMi6SA?cluster=devnet) | 단일 서명으로 100 USDC 수령. 직후 금고 3,800 USDC, 공개 회차 12/50대 |

## 로컬에서 지급 프로그램 확인하기

기존 공동주문 프로그램은 README의 Anchor 빌드로 준비합니다. 지급 프로그램은 SBPFv3로 별도 빌드합니다. 지급 프로그램을 검증한 도구는 `cargo-build-sbf 4.6.0`, platform-tools v1.56, Agave validator 4.5.0-rc.1입니다. 기존 공동주문 프로그램용 CLI와 별도 디렉터리에 설치하고, 아래 두 명령을 실행하는 셸에서 v3 빌드 도구와 새 validator를 PATH 앞에 둡니다. [Anza의 SBPFv3 도구 안내](https://github.com/anza-xyz/cargo-build-sbf#sbfpv3-migration)

```sh
npm run build:dispenser
npm run test:dispenser
```

테스트는 독립 로컬 검증기를 띄워 첫 수령, 중복 거절, 금고 부족 시 거래 취소, 수령 뒤 1대 주문, 지급량 변경 권한과 기존 수령 기록 유지를 확인합니다. 포트가 사용 중이면 `DISPENSER_TEST_PORT`로 다른 포트를 지정할 수 있습니다.

발행 권한이 있는 운영자는 로컬에서 `node scripts/configure-dispenser.mjs <지갑당-USDC>`로 지급량을 변경할 수 있습니다. 최초 설정 때만 두 번째 인자로 지급 가능 횟수를 받아 금고를 충전합니다. 화면은 같은 온체인 설정의 지급량을 읽습니다. [지급 설정 계정](https://explorer.solana.com/address/pTquaEqtUszJ3NBhULFYJZhWGh3Dum6k3ME52Pty6Tg?cluster=devnet)
