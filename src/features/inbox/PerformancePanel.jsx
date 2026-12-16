import { useState, useSyncExternalStore } from "react";
import { Copy, Download, RotateCcw, Square } from "lucide-react";
import { latencyTracker, measurementMode, SAMPLE_LIMIT } from "../../services/latencyTracker.js";

const action = "inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-50";

function downloadCsv(startedAtMs) {
  const blob = new Blob([latencyTracker.toCsv()], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `omniinbox-${measurementMode}-${startedAtMs}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Results({ groups }) {
  if (!groups.length) return <p>Chờ yêu cầu REST hoặc tin mới từ Simulator…</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <table aria-label="Hiệu năng REST và WebSocket" className="w-full whitespace-nowrap text-right tabular-nums [&_td]:px-2 [&_th]:px-2 [&_th]:py-1">
        <thead className="bg-[var(--bg-surface-subtle)]">
          <tr>
            <th className="text-left">Phép đo</th>
            <th>Tổng</th><th>Thành công</th><th>Lỗi</th><th>Timeout</th><th>Đang chờ</th>
            <th>p50 (ms)</th><th>p95 (ms)</th>
          </tr>
        </thead>
        <tbody className="font-mono text-[var(--text-primary)]">
          {groups.map(group => (
            <tr key={group.operation} className="border-t border-[var(--border-subtle)]">
              <th scope="row" className="text-left font-medium">
                <span className="mr-2 text-[var(--text-secondary)]">{group.kind}</span>
                {group.operation}
              </th>
              <td>{group.total}</td><td>{group.count}</td>
              <td>{group.kind === "WS" ? "—" : group.errors}</td>
              <td>{group.kind === "WS" ? "—" : group.timeouts}</td>
              <td>{group.kind === "WS" ? "—" : group.pending}</td>
              <td>{group.p50 ?? "—"}</td><td>{group.p95 ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function recordingLabel(stopped, full) {
  if (stopped) return "Đã dừng";
  return full ? "Đã đủ mẫu" : "Đang đo";
}

export default function PerformancePanel() {
  const stats = useSyncExternalStore(latencyTracker.subscribe, latencyTracker.getStats);
  const [notice, setNotice] = useState(null);
  const full = stats.total >= SAMPLE_LIMIT;
  const empty = stats.total === 0;

  async function copyCsv() {
    try {
      await navigator.clipboard.writeText(latencyTracker.toCsv());
      setNotice({ snapshot: stats, text: "Đã chép CSV vào bộ nhớ tạm." });
    } catch {
      setNotice({ snapshot: stats, text: "Không thể sao chép. Hãy chọn Tải CSV." });
    }
  }

  function restart() {
    if (!empty && !window.confirm("Xóa số liệu của phiên này và bắt đầu đo lại?")) return;
    latencyTracker.clear();
    setNotice(null);
  }

  return (
    <section aria-label="Đo hiệu năng" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <strong className="text-[var(--text-primary)]">Hiệu năng · {measurementMode}</strong>
          <span>{recordingLabel(stats.stopped, full)} · {stats.total}/{SAMPLE_LIMIT}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={action} disabled={stats.stopped} onClick={() => latencyTracker.stop()}>
            <Square size={12} /> Dừng đo
          </button>
          <button type="button" className={action} onClick={restart}>
            <RotateCcw size={12} /> Phiên mới
          </button>
          <button type="button" className={action} onClick={copyCsv} disabled={empty}>
            <Copy size={12} /> Xuất CSV
          </button>
          <button type="button" className={action} onClick={() => downloadCsv(stats.startedAtMs)} disabled={empty}>
            <Download size={12} /> Tải CSV
          </button>
        </div>
      </div>
      {full && <p role="alert">Đã đạt giới hạn. Hãy lưu CSV và mở phiên mới để nhận thêm mẫu.</p>}
      <Results groups={stats.groups} />
      <p>Chỉ tính p50/p95 trên mẫu thành công của tab này. WS đếm tin duy nhất từ Simulator đến Portal trên cùng máy. Đối chiếu số gửi ở tab Simulator.</p>
      {notice?.snapshot === stats && <output className="block">{notice.text}</output>}
    </section>
  );
}
