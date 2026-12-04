export const localPort = Number(process.env.DEMO_LOCAL_PORT ?? 18899);
if (!Number.isInteger(localPort) || localPort < 1024 || localPort > 65495) {
  throw new Error('DEMO_LOCAL_PORT는 1024~65495 사이의 정수여야 합니다.');
}
export const localRpc = 'http://127.0.0.1:' + localPort;
