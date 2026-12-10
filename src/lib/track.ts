/**
 * 計測イベントの送信口。MVP では送り先なし（no-op）。
 * 将来ここに分析基盤への送信を足す。
 */
export function track(event: string, props?: Record<string, unknown>): void {
  void event;
  void props;
}
