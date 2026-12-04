# 시험용 USDC 공동주문 devnet 실행 기록

2026-12-03 00:16:27 KST에 기존 프로그램 ID로 처음 배포했습니다. 00:17:15~00:18:24 KST 시연 거래 15건과 배포 거래 모두 공식 devnet RPC에서 `finalized`로 확인했습니다. [프로그램](https://explorer.solana.com/address/EqJRw5mguNpCxjFeMr82nWVXfTUkKmR9Usu7UgHzAsPc?cluster=devnet) · [최초 배포 거래](https://explorer.solana.com/tx/4PDxXF8jvH3Weczn1PSBJs2SdkqvHxSXtDXBRc9eCF8ihyhTmRbGSFHoVCHHoADhHW8dQrmzsbSDahFEBZPTa9Zd?cluster=devnet)

네트워크 `devnet` · genesis hash `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG`

Program ID `EqJRw5mguNpCxjFeMr82nWVXfTUkKmR9Usu7UgHzAsPc` · upgrade authority `nWokexqmrojGPrb7DS7mao7h3kMNHD5gAo5xQpbv6KR`

배포 슬롯은 528706488, ProgramData 계정은 `99DM4CSwNFnePEi5TRgc4XSeiysKRadq8HrCPGqWAH2R`입니다. `solana program dump`로 내려받은 203,192바이트와 배포에 사용한 파일의 SHA-256이 `9a6f7fed628ceecc6fd51dd2a4f9cbf7e2fb9e48ac905ee74dc100c32ffe0124`로 일치했습니다.

## 2026-12-08 제자리 업그레이드

같은 프로그램 ID에 새 회차의 수수료를 1%·고정 금고로 묶고 Circle USDC를 허용 목록으로 받는 버전을 배포했습니다. 이 날짜 전의 거래는 모두 이전 버전에서 실행됐습니다. Devnet이 SBPFv0·v1 바이너리의 배포를 `Detected sbpf_version required by the executable which are not enabled`로 거절해 같은 소스를 SBPFv3로 빌드했습니다. 회차·주문 계정 구조와 명령 인자는 바뀌지 않았습니다.

| 항목 | 값 |
|---|---|
| 업그레이드 거래 | [2Uj1uG8cZdsUFP51…](https://explorer.solana.com/tx/2Uj1uG8cZdsUFP51s4ZL4aX1YEia93B3uqsbhHJiXkcLA4xxnPxxsxsNzx7soxf5M7oCiBvHjKMQikFMrfidp4Qm?cluster=devnet) |
| ProgramData 10,240바이트 확장 거래 | [3Gvc63LidVbfXMcq…](https://explorer.solana.com/tx/3Gvc63LidVbfXMcqdhjJ1NNPnT1GaqgKs1nqvvKDngX4rs5J2tDMNgjFgvqYtok3MrB8XzjokcaRWwv6HFijcv6t?cluster=devnet) |
| 마지막 배포 슬롯 | 528706488 → 530645172 |
| 새 바이너리 | SBPFv3 173,144바이트 · SHA-256 `6c766312fdcd09f7c594deaff4d3594ef7cb6f899a3f06f2fe24d248027fb6ff` · `npm run build:v3` (cargo-build-sbf 4.6.0, platform-tools v1.56) |
| 이전 바이너리 | SBPFv0 203,192바이트 · SHA-256 `9a6f7fed628ceecc6fd51dd2a4f9cbf7e2fb9e48ac905ee74dc100c32ffe0124` |
| 권한 지갑 잔액 | 1.803226350 → 1.877644950 SOL |

Agave 4.x 로더가 업그레이드 때 ProgramData를 새 바이너리 크기로 줄이고 남는 임대료를 돌려줘 잔액이 늘었습니다. ProgramData 예치금은 0.523664875 SOL에서 확장 뒤 0.550032875 SOL, 업그레이드 뒤 0.446291275 SOL입니다. 버퍼 쓰기 재시도를 포함한 거래 수수료는 0.002955000 SOL입니다.

업그레이드 전에 Agave 4.5.0-rc.1 로컬 검증기에 이전 바이너리를 올리고 devnet의 진행 중 회차, 금고, 시험 mint를 복제해 같은 업그레이드를 실행했습니다. 업그레이드 뒤 예치가 12대에서 13대로 늘었습니다. 원래 소스(커밋 `b87154f`)를 SBPFv3로 빌드한 되돌리기용 바이너리(172,256바이트, SHA-256 `a94cc559ee17fa50104303c30b374c49dcb624f68a0e1ae990d3e7e55b69c16f`)로 다시 배포한 뒤에도 예치가 13대에서 14대로 늘었습니다.

업그레이드 직후 devnet에서 거래를 보내지 않고 `simulateTransaction`으로 확인한 결과입니다.

| 시뮬레이션 | 결과 |
|---|---|
| 진행 중 회차 `G25HJQ66XgfMU9AeMLFbb8v2t9EJUNfaNCRa1zLof6LC` 계정 읽기 | 진행 중, 12/50대, 수수료 1%, 수수료 지갑 `9wu8kFJpW3PBbpKAikdsRnhf7fisW28AosDfDmReDbTM` |
| 새 지갑의 시험용 USDC 받기 | 성공 |
| 받기 + 1대 예치 | 성공 |
| 2.5% 수수료로 회차 개설 | `FeeRate`(6010)로 거절 |
| 1%·고정 금고로 회차 개설 | 성공 |

## 2026-12-08 새 버전 실행분

업그레이드한 프로그램으로 작은 회차 하나를 개설부터 차액 청구까지 실행하고, 공식 Circle devnet USDC로 회차 하나를 개설만 했습니다. 판매사는 새 지갑이고 회차 번호는 1·2라서 화면의 진행 회차 20261203(판매사 `7zy7FdHqW6D65qB3YZixZekQXAsFh4wPPjHzRB5QATu7`)과 계정이 겹치지 않습니다. 실행 뒤에도 20261203은 진행 중·12대 그대로입니다. 모든 거래는 devnet에서 `finalized`이고 서명자는 한 명입니다.

단가표는 2대 10 USDC, 3대 8 USDC, 상한 5대입니다. 구매자 셋이 1대씩 예치해 3대에서 마감했고, 판매사 서명 없이 구매자 C가 `node scripts/buyer-payout.mjs settle`로 정산했습니다. 판매사 토큰 계정이 없어서 같은 거래에서 C가 만들었습니다. 총 24 USDC 가운데 1%인 0.24 USDC가 고정 수수료 지갑으로, 23.76 USDC가 판매사로 갔고 구매자마다 차액 2 USDC를 `claim`으로 받았습니다.

| 역할 | 주소 |
|---|---|
| 판매사 | [`FH8MR1Y88btiMNMjXbCPsv9wr6qEUn3qLWWL1noxaF5d`](https://explorer.solana.com/address/FH8MR1Y88btiMNMjXbCPsv9wr6qEUn3qLWWL1noxaF5d?cluster=devnet) |
| 시험 USDC 회차 · 금고 | [`3eRJLwR6fkxuALFPKPUrJVvXNk2rKQGcJ6F36ViHgRBR`](https://explorer.solana.com/address/3eRJLwR6fkxuALFPKPUrJVvXNk2rKQGcJ6F36ViHgRBR?cluster=devnet) · `C3CmtxFJnezQ3Vcd87rJCKUnMK3a6mwjca53JAnQhrD3` |
| Circle devnet USDC 회차 · 금고 | [`4EAwY6Z7LsCu3ZxSRArReHUNseRHyUtWwA7S5UfXZJg4`](https://explorer.solana.com/address/4EAwY6Z7LsCu3ZxSRArReHUNseRHyUtWwA7S5UfXZJg4?cluster=devnet) · `4Tup339SCZWQnvq2pcocYXW9ePX8BsXFjfjTnXNo6Adh` |
| 구매자 A · B · C | `31mj68KqQVQW7AvsGPdpmztGtxCnq9HUCS41LxENETFk` · `2hW8YA1caYhXJRJn674bHWMmsB8Mv48PkR7WLJJkz3hz` · `E1Br7fojDwjBWV8a5eFahya3CJhiXDPCQz41jqtiCQjz` |
| 수수료 지갑 | `9wu8kFJpW3PBbpKAikdsRnhf7fisW28AosDfDmReDbTM` |

각 거래 확인 뒤 읽은 시험 USDC 잔액입니다. 수수료 지갑은 이전 시연에서 받은 64 USDC를 갖고 있었습니다. 대시는 계정이 없을 때입니다.

| 실행 | 서명 | 판매사 | 수수료 지갑 | A | B | C | 금고 |
|---|---|---:|---:|---:|---:|---:|---:|
| 준비: 판매사·구매자 SOL과 시험 USDC 10씩 | [4xWFHspiWHME…](https://explorer.solana.com/tx/4xWFHspiWHMEEh92zja6jWPo5DRJeJ6DhPLhAgUdi8g8Rze9bg1TihGepfmoiQHV2StnQmCpwWdWV1THh2XyKEyv?cluster=devnet) | — | 64 | 10 | 10 | 10 | — |
| 개설: 시험 USDC 회차 (2대 10, 3대 8, 상한 5, 수수료 1%) | [2QsNfGXJhske…](https://explorer.solana.com/tx/2QsNfGXJhskeUsbVFbYL5tGM9vNmMjvu37oJdvbAqYgbmUh3oFTKg9TXTJvcsZgz3QTP4fxk7dNVs3WvTXQZ944?cluster=devnet) | — | 64 | 10 | 10 | 10 | 0 |
| 개설만: Circle devnet USDC 회차 (동결 권한 있음) | [W8zSXQbrf9pj…](https://explorer.solana.com/tx/W8zSXQbrf9pjwGocVwnMavvefSnhWQcwovaGvLYrKf3HwqkAPazPdRVEaVxKNRAeEXSw5Snsg5KfU9tbAJA5Trt?cluster=devnet) | — | 64 | 10 | 10 | 10 | 0 |
| 예치: 구매자 A 1대 | [5ZigSM76skV8…](https://explorer.solana.com/tx/5ZigSM76skV89D2BNmAFm58766RttYGnh5dtGWRsGpKPmSmm3txeSK1Wd5ghVbcEwTiff7EfXE2rg1TdnJYn8f8R?cluster=devnet) | — | 64 | 0 | 10 | 10 | 10 |
| 예치: 구매자 B 1대 | [ALdFNjbZNL5v…](https://explorer.solana.com/tx/ALdFNjbZNL5vq62T3oTBKbhAi9Wo5LiNEay5KyjkfJu9r3k8ifHzUC3NQxpkuX1DAhEB4BDHpT5z3U7BXBsezwT?cluster=devnet) | — | 64 | 0 | 0 | 10 | 20 |
| 예치: 구매자 C 1대 | [4qXxtqz5QDfB…](https://explorer.solana.com/tx/4qXxtqz5QDfBf7N1Mn1k8Tvk7Apa7tSdunFsiZHo8M5DLgDiRBsUH1dXLdHSuDiszbPCEXLBoCXXjJwFZ1s41f6b?cluster=devnet) | — | 64 | 0 | 0 | 0 | 30 |
| 정산: 구매자 C 혼자 (판매사 토큰 계정도 생성) | [2bW1K18myRvF…](https://explorer.solana.com/tx/2bW1K18myRvFFUp2qWUeGZafuS2ShGtMZC1cJLftv5eeGGancenbtyVK5zDfB5uNRDYDDDM7Fgb66V2wbtxhf8GN?cluster=devnet) | 23.76 | 64.24 | 0 | 0 | 0 | 6 |
| 차액 청구: 구매자 A | [3TTAKbss8zQ7…](https://explorer.solana.com/tx/3TTAKbss8zQ7RiuUdadi92xA5DTzCNg9BmC6pRvNqTE3FXh4os1TDsHGPxJmcSeK5oMP3vDnK3NxCgffgsAuUwBN?cluster=devnet) | 23.76 | 64.24 | 2 | 0 | 0 | 4 |
| 차액 청구: 구매자 B | [nh2YiHQs2jgS…](https://explorer.solana.com/tx/nh2YiHQs2jgSytzXFgpFFPzLHcTkk89KzRdbtCMqrAhwGhBZBUPN3CzZecW7CxmxLLRtK9Ec8ss9zfS7aohnitj?cluster=devnet) | 23.76 | 64.24 | 2 | 2 | 0 | 2 |
| 차액 청구: 구매자 C | [5yBtF1TXr3c3…](https://explorer.solana.com/tx/5yBtF1TXr3c3PJpaUMYuhHZTzMdJGRjCWaS8wrb5326N6DKZozpFqYAVh9F8We2CkQmr8fE5hUSnR1Ez7ufXbL7P?cluster=devnet) | 23.76 | 64.24 | 2 | 2 | 2 | 0 |

Circle 회차는 mint `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`(동결 권한 `CJtyoKSLrktozQzjERTiK3btQtiTK3nN4QrqGHLidyCT`)로 열렸고 예치는 0입니다. Circle faucet은 쓰지 않았습니다.

권한 지갑은 1.877644950에서 1.867812975 SOL이 됐습니다(9,831,975 lamports 송금·수수료). 판매사와 구매자 지갑에 최소 잔액 1,333,400 lamports가 남아 있어 실제로 쓴 금액은 8,498,575 lamports(0.008498575 SOL)입니다. 회차 2개, 금고 2개, 주문 3개, 토큰 계정 4개의 임대 예치금과 거래 10건의 수수료 50,000 lamports입니다.

## 2026-12-03 첫 배포와 시연 (이전 버전 실행분)

| 배포·시연 단계 | 권한 지갑의 devnet SOL 잔액 | 해당 단계 출금액 |
|---|---:|---:|
| 배포 전 | 2.600000000 | — |
| 배포 직후 | 2.074887825 | 0.525112175 |
| 시연 완료 | 2.063725625 | 0.011162200 |

시험용 mint `71GUtHWeR6YJGAM8Rfwv44fspEWPavehgMYi3rxu43a4` (SPL Token, 소수 6자리)

| 회차 | 계정 | 금고 |
|---|---|---|
| 성사 | `HTytu4s9DQR2mfUDm5LzAiRpseZL6PDFxbNUy12tiUHW` | `E3Qy4Z3Zh2vbhfH3Bzqb5rJjxyfFo8CaweQvbTJT4sre` |
| 미달 | `AWhuQSoaaZGNzrfNwFcoepz4axRcUVCvJRLWgEFbBLZK` | `EqK9eWsXrirh2TDkTLUfLYZhFE8vMy6yKzhX9mz5c8XR` |

| 역할 | 지갑 |
|---|---|
| seller | `7zy7FdHqW6D65qB3YZixZekQXAsFh4wPPjHzRB5QATu7` |
| fee | `9wu8kFJpW3PBbpKAikdsRnhf7fisW28AosDfDmReDbTM` |
| first | `AKmZkhwHbnkpTDLDMCAs6PWRhUT3vCwHvedwvJJQexMD` |
| bulk | `5FtHrFiyKBr27agjVNukk9xuiG7aEERjBAA2ApLmWoY8` |
| refund | `Hf7wzBoZs2cKaPethd46SD2aHmnia23kct5DD8rh5FD6` |

## 거래별 확인된 토큰 잔액 (이전 버전 실행분)

수량 단위는 시험용 USDC입니다. 대시는 해당 계정을 생성하기 전입니다. 각 행은 거래 확인 후 RPC에서 읽었습니다.

| 실행 | 서명 및 탐색기 | 판매사 | 수수료 | 첫 구매자 | 추가 구매자 | 미달 구매자 | 성사 금고 | 미달 금고 |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 시험용 USDC 발행 계정 생성 | [39ff5QiMfNsbb7BnXoy8hCHrNBanqa7yJ64Ti3Lwxmr8tQ4zB1nQ6UiSJAaox7QEHSAUVTH9HkyZdsY25yQZdRtP](https://explorer.solana.com/tx/39ff5QiMfNsbb7BnXoy8hCHrNBanqa7yJ64Ti3Lwxmr8tQ4zB1nQ6UiSJAaox7QEHSAUVTH9HkyZdsY25yQZdRtP?cluster=devnet) | — | — | — | — | — | — | — |
| 판매사 계정 준비 | [2maiYmPk9vCcBdBUwjsD73MK3BafPsgHMVHGQehXm3MvDMsaj3i5oH6zZNqLAoiByG6wLHWWTPEKHCFLcfUEFwGg](https://explorer.solana.com/tx/2maiYmPk9vCcBdBUwjsD73MK3BafPsgHMVHGQehXm3MvDMsaj3i5oH6zZNqLAoiByG6wLHWWTPEKHCFLcfUEFwGg?cluster=devnet) | 0 | — | — | — | — | — | — |
| 수수료 계정 준비 | [48CefyL3AjcpD6AeUKGCCqZXrLeWwfbYsSnQPEhjYTnU47u9Pd6kxq2yuuRqxCpN5rhySt2iFN17svCATAPrJBDj](https://explorer.solana.com/tx/48CefyL3AjcpD6AeUKGCCqZXrLeWwfbYsSnQPEhjYTnU47u9Pd6kxq2yuuRqxCpN5rhySt2iFN17svCATAPrJBDj?cluster=devnet) | 0 | 0 | — | — | — | — | — |
| 첫 구매자 계정 준비 | [63yBn3SfouNw1HERnJoDXiXGTVpCDkLaenHh2Gj2ALJdQYMgrkQwhmpWzV1uis6qqC7gPeb6gJbBXfz8wU528CTx](https://explorer.solana.com/tx/63yBn3SfouNw1HERnJoDXiXGTVpCDkLaenHh2Gj2ALJdQYMgrkQwhmpWzV1uis6qqC7gPeb6gJbBXfz8wU528CTx?cluster=devnet) | 0 | 0 | 100 | — | — | — | — |
| 추가 구매자 계정 준비 | [8pRftmCcBLfm9oXHwacw57b6fB4BRoZBuX5Ct6nT3FMEWYuWYNCyZ5KsdY3MZfuctK5uEyx5Zeb1PGjMe42eqKx](https://explorer.solana.com/tx/8pRftmCcBLfm9oXHwacw57b6fB4BRoZBuX5Ct6nT3FMEWYuWYNCyZ5KsdY3MZfuctK5uEyx5Zeb1PGjMe42eqKx?cluster=devnet) | 0 | 0 | 100 | 1,900 | — | — | — |
| 미달 구매자 계정 준비 | [24vkYr358e5r9eMaC7QkkZhtFByA8q9Tc7L3LSTDoxD3s9Xkyk76qepgB7fSdWkBAeiPM4aYCeoSVBkkj2H867y6](https://explorer.solana.com/tx/24vkYr358e5r9eMaC7QkkZhtFByA8q9Tc7L3LSTDoxD3s9Xkyk76qepgB7fSdWkBAeiPM4aYCeoSVBkkj2H867y6?cluster=devnet) | 0 | 0 | 100 | 1,900 | 900 | — | — |
| 두 회차 개설 | [X3Am4m4CWmtERY5VrwbS9uGG9ZHMAX6563q3gpL84iAQqHXL5squGXfnGxL2sUjU5NrQnY1SHMoeMqa8SVM9HY3](https://explorer.solana.com/tx/X3Am4m4CWmtERY5VrwbS9uGG9ZHMAX6563q3gpL84iAQqHXL5squGXfnGxL2sUjU5NrQnY1SHMoeMqa8SVM9HY3?cluster=devnet) | 0 | 0 | 100 | 1,900 | 900 | 0 | 0 |
| 첫 구매자 1대 예치 | [2PeEwBq4doTUMRkVo2pJEP2d8GQQ3SPpbFt5hQHbVtCCKnzj4XpywdQ5tV6BsjSw3iecwMw4DvYfWLHkeJzHefRM](https://explorer.solana.com/tx/2PeEwBq4doTUMRkVo2pJEP2d8GQQ3SPpbFt5hQHbVtCCKnzj4XpywdQ5tV6BsjSw3iecwMw4DvYfWLHkeJzHefRM?cluster=devnet) | 0 | 0 | 0 | 1,900 | 900 | 100 | 0 |
| 추가 18대 예치 | [4pW9q8R2KfsPQVXu4PApGuRRmRjgqJtWheEC3VVv6kEDKeyd79jsuAhNS1LwbBTfPV6xyTSMat4Lv6KSHiK12RTW](https://explorer.solana.com/tx/4pW9q8R2KfsPQVXu4PApGuRRmRjgqJtWheEC3VVv6kEDKeyd79jsuAhNS1LwbBTfPV6xyTSMat4Lv6KSHiK12RTW?cluster=devnet) | 0 | 0 | 0 | 100 | 900 | 1,900 | 0 |
| 미달 9대 예치 | [4TUoKbpxKxqiLZ9cGvMQn9EHmmcKhXtGDe1cAXnd2LtCcBvv27TJPzzdoEEiZ8LbM33Bb1Tp6fzbcWVt6EjRGFFA](https://explorer.solana.com/tx/4TUoKbpxKxqiLZ9cGvMQn9EHmmcKhXtGDe1cAXnd2LtCcBvv27TJPzzdoEEiZ8LbM33Bb1Tp6fzbcWVt6EjRGFFA?cluster=devnet) | 0 | 0 | 0 | 100 | 0 | 1,900 | 900 |
| 20번째 예치 | [3fKJqF1B8nQvFq2cm8YZoMeckWMxwcXUrM525hbiXXFktvvoZXXqygC3GsCULnq7J8pjTP6s3iZvp5tpJGyS721e](https://explorer.solana.com/tx/3fKJqF1B8nQvFq2cm8YZoMeckWMxwcXUrM525hbiXXFktvvoZXXqygC3GsCULnq7J8pjTP6s3iZvp5tpJGyS721e?cluster=devnet) | 0 | 0 | 0 | 0 | 0 | 2,000 | 900 |
| 성사 회차 정산 | [3i3vwT2UsNzGyjReMvpDo185xDfVCY1qRTxMmDHHEmeEQWPGec7wSTztKpYKQMP91iCqprMX3ztsxUf44Fp6YHhu](https://explorer.solana.com/tx/3i3vwT2UsNzGyjReMvpDo185xDfVCY1qRTxMmDHHEmeEQWPGec7wSTztKpYKQMP91iCqprMX3ztsxUf44Fp6YHhu?cluster=devnet) | 1,584 | 16 | 0 | 0 | 0 | 400 | 900 |
| 첫 구매자 차액 청구 | [3V9G5wdbLMWE536M9mKWtebsyQ2a3NLnrKprGi5St4sS7p4siRBydsooCJ7c1FZoRD46FNdqFGfpwUhozS4TouZ6](https://explorer.solana.com/tx/3V9G5wdbLMWE536M9mKWtebsyQ2a3NLnrKprGi5St4sS7p4siRBydsooCJ7c1FZoRD46FNdqFGfpwUhozS4TouZ6?cluster=devnet) | 1,584 | 16 | 20 | 0 | 0 | 380 | 900 |
| 추가 구매자 차액 청구 | [2TuDbr1rWuabNrMwGwwqnRfXmuv2tj3JjXo6K8ZV7F7f57ctEixNduMNuNE54ucM5qT593igsQS3UgsJaxzFSMt1](https://explorer.solana.com/tx/2TuDbr1rWuabNrMwGwwqnRfXmuv2tj3JjXo6K8ZV7F7f57ctEixNduMNuNE54ucM5qT593igsQS3UgsJaxzFSMt1?cluster=devnet) | 1,584 | 16 | 20 | 380 | 0 | 0 | 900 |
| 미달 전액 반환 | [2FXDZEaxobshi8UYe89cEwK4QS5GKCzbRdWoQQ2ave2MmWB1XRwGMXnvpcKfXfcwuoGwPBt8s1oYDK8LHmaRyqZp](https://explorer.solana.com/tx/2FXDZEaxobshi8UYe89cEwK4QS5GKCzbRdWoQQ2ave2MmWB1XRwGMXnvpcKfXfcwuoGwPBt8s1oYDK8LHmaRyqZp?cluster=devnet) | 1,584 | 16 | 20 | 380 | 900 | 0 | 0 |

20대의 예치 합계 2,000에서 판매사 1,584, 수수료 16, 구매자 차액 400을 지급했습니다. 9대의 예치 합계 900은 미달 구매자가 단독 서명한 반환 거래로 회수했습니다. 두 금고의 마지막 잔액은 0입니다.

## 거래와 화면 대조

공식 RPC의 `getTransaction`으로 시연 15건에서 해당 mint의 거래 전후 토큰 잔액을 위 표와 대조했습니다. 정산 한 건에서 성사 금고가 1,600 USDC 줄고 판매사와 수수료 수취처가 각각 1,584와 16 USDC를 받았습니다. 첫 구매자와 추가 구매자는 각자 서명해 20과 380 USDC를 청구했습니다. 반환 거래 서명자는 위 표의 미달 구매자 한 명이었고, 금고가 900→0, 구매자가 0→900 USDC로 바뀌었습니다.

`DEMO_CLUSTER=devnet npm run dev` 화면에서 마감 전에는 첫 구매자 예상 차액 20 USDC를 확인했습니다. 마감 뒤에는 성사 회차가 ‘정산 완료’, 미달 회차가 ‘반환 완료’로 표시됐습니다. 시험 지갑 파일이 없는 디렉터리에서 다시 연 화면도 공개 회차 주소로 같은 장부와 devnet 거래 링크 15개를 표시했습니다.

배포 전 `solana program show` 결과는 아래와 같았으며, 같은 ID의 `getAccountInfo` 값도 `null`이었습니다.

```text
Error: Unable to find the account EqJRw5mguNpCxjFeMr82nWVXfTUkKmR9Usu7UgHzAsPc
```

최초 버퍼 업로드 중 공식 RPC가 다음 응답을 반환했습니다. 요청 간격을 늘려 같은 버퍼에서 재개했습니다.

```text
{"jsonrpc":"2.0","error":{"code": 429,"message":"Too many requests from your IP"}, "id": 1 }
```
