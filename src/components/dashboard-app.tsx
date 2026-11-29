"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Activity, AlertTriangle, ArrowRight, BarChart3, Bell, Boxes, CalendarDays, Check,
  CircleDollarSign, Clock3, Factory, FileCheck2, FileText, Gauge,
  ImageUp, Mail, PackageCheck, RefreshCw, ScanLine, Send,
  ShieldCheck, Sparkles, Truck, UploadCloud, UsersRound, Warehouse,
  Wheat, X, Zap,
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip,
  XAxis, YAxis,
} from "recharts";
import type { DashboardData } from "@/lib/dashboard";
import type { Section } from "@/app/[section]/page";

const navItems = [
  { slug: "mal-kabul", label: "Mal Kabul", icon: ScanLine },
  { slug: "uretim", label: "Üretim", icon: Factory },
  { slug: "paket", label: "Paket", icon: PackageCheck },
  { slug: "sevkiyat", label: "Sevkiyat", icon: Truck },
  { slug: "faturalandirma", label: "Faturalandırma", icon: FileCheck2 },
  { slug: "mali", label: "Mali Ekran", icon: CircleDollarSign },
  { slug: "personel", label: "Personel", icon: UsersRound },
  { slug: "verimlilik", label: "Verimlilik", icon: BarChart3 },
] as const;

const pageMeta: Record<Section, { kicker: string; title: string }> = {
  "mal-kabul": { kicker: "Tedarik ve doğrulama", title: "Mal Kabul Merkezi" },
  uretim: { kicker: "Planlama ve kapasite", title: "Üretim Kontrolü" },
  paket: { kicker: "Çıktı ve kalite", title: "Paketleme Merkezi" },
  sevkiyat: { kicker: "Dağıtım operasyonları", title: "Sevkiyat Planı" },
  faturalandirma: { kicker: "Belge ve e-posta", title: "Faturalandırma" },
  mali: { kicker: "Gün sonu görünümü", title: "Mali Kontrol" },
  personel: { kicker: "İnsan ve zaman", title: "Personel Yönetimi" },
  verimlilik: { kicker: "Karşılaştırmalı analiz", title: "Verimlilik Merkezi" },
};

const money = (value: number) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 }).format(value);
const decimal = (value: number, digits = 1) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: digits }).format(value);

function statusClass(status: string) {
  if (/POSTED|SENT|TAMAMLANDI|APPROVED|Çalışıyor/.test(status)) return "badge badge-green";
  if (/FAILED|REJECTED|RED|kritik/i.test(status)) return "badge badge-red";
  if (/PENDING|REVIEW|HAZIR|PLANLANDI|CORRECTION/.test(status)) return "badge badge-orange";
  if (/PROCESSING|SEVK/.test(status)) return "badge badge-blue";
  return "badge badge-gray";
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>;
}

function CardHeader({ title, copy, action }: { title: string; copy?: string; action?: React.ReactNode }) {
  return <div className="card-head"><div><h2 className="card-title">{title}</h2>{copy && <p className="card-copy">{copy}</p>}</div>{action}</div>;
}

function Metric({ icon: Icon, value, label, delta }: { icon: typeof Activity; value: string; label: string; delta?: string }) {
  return <Card className="metric"><div className="metric-icon"><Icon size={17} /></div>{delta && <span className="metric-delta">{delta}</span>}<div className="metric-value">{value}</div><div className="metric-label">{label}</div></Card>;
}

function Progress({ label, value, tone = "" }: { label: string; value: number; tone?: string }) {
  return <div><div className="progress-label"><span>{label}</span><strong>%{decimal(value)}</strong></div><div className="progress"><div className={`progress-bar ${tone}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div></div>;
}

type JsonResult = Record<string, unknown>;

export function DashboardApp({ initialData, section }: { initialData: DashboardData; section: Section }) {
  const [data, setData] = useState(initialData);
  const [working, setWorking] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; error?: boolean } | null>(null);
  const [chatText, setChatText] = useState("Miktarı 7 kg yap");
  const [file, setFile] = useState<File | null>(null);
  const meta = pageMeta[section];

  async function refresh() {
    const response = await fetch("/api/dashboard", { cache: "no-store" });
    setData(await response.json());
  }

  async function call(label: string, url: string, options: RequestInit = {}) {
    setWorking(label);
    try {
      const response = await fetch(url, options);
      const result = await response.json() as JsonResult;
      if (!response.ok) throw new Error(String(result.error || "İşlem başarısız."));
      setToast({ text: String(result.replyText || result.warning || `${label} tamamlandı.`) });
      await refresh();
      return result;
    } catch (error) {
      setToast({ text: error instanceof Error ? error.message : "İşlem başarısız.", error: true });
      return null;
    } finally {
      setWorking(null);
      window.setTimeout(() => setToast(null), 5500);
    }
  }

  async function uploadDocument() {
    if (!file) return setToast({ text: "Önce bir belge fotoğrafı seçin.", error: true });
    const form = new FormData();
    form.append("document", file);
    await call("Belge yükleme", "/api/receipts", { method: "POST", body: form });
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark">F360</div><div><div className="brand-name">Fabrika360</div><div className="brand-sub">OPERASYON PLATFORMU</div></div></div>
        <div className="nav-label">OPERASYON</div>
        <nav className="nav-list">
          {navItems.map((item) => { const Icon = item.icon; return <Link key={item.slug} href={`/${item.slug}`} className={`nav-item ${item.slug === section ? "active" : ""}`}><Icon size={16} />{item.label}</Link>; })}
        </nav>
        <div className="sidebar-footer"><div className="live-row"><span className="live-dot" />SQLite ve n8n yerel</div><div className="sidebar-foot-title">Demo güvenlik modu</div><div className="sidebar-foot-copy">Gerçek dış servisler yapılandırılmadıkça canlı gönderim yapılmaz.</div></div>
      </aside>
      <main className="main">
        <header className="topbar"><div><div className="page-kicker">{meta.kicker}</div><h1 className="page-title">{meta.title}</h1></div><div className="top-actions"><div className="date-pill"><CalendarDays size={14} />7 Ağustos 2026, Cuma</div><button className="icon-button" aria-label="Verileri yenile" onClick={refresh}><RefreshCw size={15} /></button><button className="icon-button" aria-label="Bildirimler"><Bell size={15} /></button></div></header>
        {section === "mal-kabul" && <GoodsReceiptScreen data={data} working={working} file={file} setFile={setFile} uploadDocument={uploadDocument} call={call} chatText={chatText} setChatText={setChatText} />}
        {section === "uretim" && <ProductionScreen data={data} working={working} call={call} />}
        {section === "paket" && <PackagingScreen data={data} working={working} call={call} />}
        {section === "sevkiyat" && <ShipmentScreen data={data} working={working} call={call} />}
        {section === "faturalandirma" && <InvoiceScreen data={data} working={working} call={call} />}
        {section === "mali" && <FinanceScreen data={data} />}
        {section === "personel" && <PersonnelScreen data={data} />}
        {section === "verimlilik" && <EfficiencyScreen data={data} />}
      </main>
      {toast && <div className={`toast ${toast.error ? "error" : ""}`}>{toast.text}</div>}
    </div>
  );
}

type ScreenProps = { data: DashboardData; working: string | null; call: (label: string, url: string, options?: RequestInit) => Promise<JsonResult | null> };

function GoodsReceiptScreen({ data, working, file, setFile, uploadDocument, call, chatText, setChatText }: ScreenProps & { file: File | null; setFile: (file: File | null) => void; uploadDocument: () => void; chatText: string; setChatText: (value: string) => void }) {
  const receipt = data.receipts[0];
  const timeline = [
    { title: "Belge alındı", copy: receipt?.documentPath ? "Fotoğraf güvenli depoya kaydedildi" : "Örnek Vision kaydı kullanılıyor", done: Boolean(receipt) },
    { title: "Vision analizi", copy: receipt?.lastVision ? `${receipt.lastVision.model} • ${receipt.lastVision.durationMs} ms` : "Kullanıcı kontrolü bekleniyor", done: Boolean(receipt?.lastVision) || receipt?.status === "VISION_REVIEW" },
    { title: "WhatsApp onayı", copy: receipt?.approval ? `${receipt.approval.provider} • ${receipt.approval.status}` : "Henüz talep oluşturulmadı", done: Boolean(receipt?.approval) },
    { title: "Stoğa işlendi", copy: receipt?.status === "STOCK_POSTED" ? "Idempotent stok hareketi tamamlandı" : `Güncel sürüm V${receipt?.version ?? 1}`, done: receipt?.status === "STOCK_POSTED" },
  ];
  async function localMessage(text: string) {
    if (!receipt) return;
    await call("WhatsApp webhook testi", "/api/integrations/n8n/approval-callback", { method: "POST", headers: { "Content-Type": "application/json", "x-fabrika360-local-test": "true" }, body: JSON.stringify({ providerMessageId: `local-${Date.now()}`, phone: "+905551234567", text, receiptCode: receipt.code }) });
  }
  return <div className="stack">
    <div className="grid grid-4">
      <Metric icon={Wheat} value={`${decimal(data.summary.flourTotal)} kg`} label="Toplam un stoğu" delta="+5 kg aday" />
      <Metric icon={Factory} value={String(data.summary.producibleBread)} label="Üretilebilir somun" delta="Reçete: 0,25 kg" />
      <Metric icon={ShieldCheck} value={receipt ? `V${receipt.version}` : "—"} label="Aktif kayıt sürümü" delta={receipt?.status.replaceAll("_", " ")} />
      <Metric icon={Zap} value={receipt?.lastVision ? `${receipt.lastVision.durationMs} ms` : "Hazır"} label="Vision işlem süresi" delta={data.integrationConfig.visionConfigured ? "Gemini bağlı" : "Kurulum gerekli"} />
    </div>
    <div className="grid split-wide">
      <div className="stack">
        <Card className="card-pad"><CardHeader title="Belge fotoğrafı ve Vision" copy="JPEG, PNG veya WEBP • maksimum 8 MB" action={<span className="badge badge-blue"><Sparkles size={11} />Gerçek Gemini</span>} />
          <div className="grid grid-2">
            <div className="upload-zone"><div><div className="upload-icon"><UploadCloud size={23} /></div><div className="upload-title">İrsaliye veya mal kabul belgesi</div><div className="upload-copy">Fotoğrafı seçin, kaydedin ve Vision ile tarayın.</div><input className="file-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /><div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 14 }}><button className="button button-outline" disabled={Boolean(working)} onClick={uploadDocument}><ImageUp size={14} />Belgeyi kaydet</button>{receipt && <button className="button button-primary" disabled={Boolean(working) || !receipt.documentPath} onClick={() => call("Vision taraması", `/api/receipts/${receipt.id}/scan`, { method: "POST" })}><ScanLine size={14} />Vision ile tara</button>}</div>{file && <div className="upload-copy">Seçilen: {file.name}</div>}</div></div>
            <div><div className="form-grid">
              <Field label="Tedarikçi" value={receipt?.supplierName ?? "—"} /><Field label="Belge no" value={receipt?.documentNumber ?? "—"} />
              <Field label="Hammadde" value={receipt?.materialName ?? "—"} /><Field label="Miktar" value={receipt?.quantity ? `${receipt.quantity} ${receipt.unit}` : "—"} />
              <Field label="Depo" value={receipt?.warehouse ?? "—"} /><Field label="Birim fiyat" value={receipt?.unitCost ? money(receipt.unitCost) : "—"} />
            </div>{receipt?.warnings?.length ? <div className="alert section-space"><div className="alert-icon"><AlertTriangle size={15} /></div><div><div className="alert-title">İnsan kontrolü gerekli</div><div className="alert-copy">{receipt.warnings.join(" • ")}</div></div></div> : <div className="alert section-space"><div className="alert-icon" style={{ background: "#e5f6ec", color: "#28764d" }}><Check size={15} /></div><div><div className="alert-title">Alanlar doğrulandı</div><div className="alert-copy">Son onaydan önce değerleri kontrol edin.</div></div></div>}
              {receipt && <button className="button button-lime section-space" disabled={Boolean(working) || receipt.status === "STOCK_POSTED"} onClick={() => call("WhatsApp onay talebi", `/api/receipts/${receipt.id}/request-approval`, { method: "POST" })}><Send size={14} />WhatsApp onayı iste</button>}
            </div>
          </div>
        </Card>
        <Card className="card-pad"><CardHeader title="İşlem zaman çizelgesi" copy={`${receipt?.code ?? "Kayıt yok"} • audit geçmişi korunur`} />
          <div className="timeline">{timeline.map((item, index) => <div className="timeline-row" key={item.title}><div className="timeline-dot-wrap"><div className={`timeline-dot ${item.done ? "done" : ""}`} />{index < timeline.length - 1 && <div className="timeline-line" />}</div><div><div className="timeline-title">{item.title}</div><div className="timeline-copy">{item.copy}</div></div><div className="timeline-time">{item.done ? "tamam" : "bekliyor"}</div></div>)}</div>
        </Card>
      </div>
      <div className="stack">
        <div className="phone"><div className="phone-screen"><div className="phone-head"><div className="phone-avatar">F</div><div><div className="phone-title">Fabrika360 Onay</div><div className="phone-sub">n8n otomasyonu • demo</div></div></div><div className="chat">
          <div className="bubble bubble-in">MAL KABUL KONTROLÜ{"\n\n"}Kod: {receipt?.code ?? "MK-2026-0001"}{"\n"}Sürüm: V{receipt?.version ?? 1}{"\n"}Hammadde: {receipt?.materialName ?? "Un"}{"\n"}Miktar: {receipt?.quantity ?? 5} {receipt?.unit ?? "kg"}{"\n"}Depo: {receipt?.warehouse ?? "Depo 1"}<div className="chat-time">12:18</div></div>
          {receipt?.corrections?.slice(0, 1).map((correction) => <div className="bubble bubble-out" key={correction.appliedAt}>DÜZELT {correction.field}={correction.newValue}<div className="chat-time">12:19 ✓✓</div></div>)}
          {receipt?.corrections?.length ? <div className="bubble bubble-in">Düzeltme uygulandı. Yeni sürüm V{receipt.version}.{"\n"}Onay: ONAY {receipt.code} V{receipt.version}<div className="chat-time">12:19</div></div> : <div className="bubble bubble-out">Miktarı 7 kg yap<div className="chat-time">12:19 ✓✓</div></div>}
        </div><div className="chat-input"><input value={chatText} onChange={(event) => setChatText(event.target.value)} aria-label="Yerel WhatsApp mesajı" /><button className="button button-primary" disabled={!receipt || Boolean(working)} onClick={() => localMessage(chatText)}><Send size={12} /></button></div></div></div>
        <Card className="card-pad"><CardHeader title="Webhook test paneli" copy={data.integrationConfig.whatsappConfigured ? "Meta WhatsApp gönderimi ve izin verilen numara hazır" : data.integrationConfig.whatsappRecipientConfigured ? "Test numarası izin listesinde; Meta credential ve gönderici kimliği bekleniyor" : "Meta bilgileri girilene kadar yerel callback testi"} action={<span className={data.integrationConfig.whatsappConfigured ? "badge badge-green" : "badge badge-orange"}>{data.integrationConfig.whatsappConfigured ? "Canlı hazır" : data.integrationConfig.whatsappRecipientConfigured ? "Meta bekliyor" : "Yerel test"}</span>} />
          <div className="grid grid-2"><button className="button button-soft" disabled={!receipt || Boolean(working)} onClick={() => localMessage(`DÜZELT miktar=7 kg`)}>Kesin komut</button><button className="button button-lime" disabled={!receipt || Boolean(working)} onClick={() => localMessage(`ONAY ${receipt?.code} V${receipt?.version}`)}>Güncel sürümü onayla</button></div>
        </Card>
      </div>
    </div>
  </div>;
}

function Field({ label, value }: { label: string; value: string }) { return <div className="field"><label>{label}</label><div className="input" style={{ display: "flex", alignItems: "center" }}>{value}</div></div>; }

function ProductionScreen({ data, working, call }: ScreenProps) {
  return <div className="stack"><div className="grid grid-4"><Metric icon={Wheat} value={`${decimal(data.summary.flourTotal)} kg`} label="Kullanılabilir un" delta="2 depo" /><Metric icon={Boxes} value={String(data.summary.producibleBread)} label="Maksimum üretim" delta="Somun" /><Metric icon={Activity} value={String(data.productionOrders.length)} label="Üretim emri" delta={`${data.summary.activeOrders} aktif`} /><Metric icon={Gauge} value={`%${decimal(data.efficiency.machineAverage)}`} label="Makine ortalaması" delta="Bugün" /></div>
    <div className="grid split-wide"><Card className="card-pad"><CardHeader title="Hammadde ve depo görünümü" copy="Reçete hesabı: stok / 0,25 kg" action={<button className="button button-primary" disabled={Boolean(working)} onClick={() => call("Üretim emri", "/api/demo/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "CREATE_ORDER" }) })}><Zap size={14} />20 adet planla</button>} /><div className="table-wrap"><table><thead><tr><th>Depo / Hammadde</th><th>Miktar</th><th>Değer</th><th>Kapasite</th></tr></thead><tbody>{data.inventories.map((row) => <tr key={row.id}><td><div className="cell-title">{row.material}</div><div className="cell-sub">{row.warehouse} • {row.location}</div></td><td><strong>{decimal(row.quantity)} {row.unit}</strong></td><td>{money(row.value)}</td><td style={{ minWidth: 150 }}><Progress label="Doluluk" value={row.utilization} /></td></tr>)}</tbody></table></div></Card>
      <Card className="card-pad"><CardHeader title="Makine kapasitesi" copy="Vardiya bazlı anlık skor" />{data.machines.map((machine) => <div key={machine.id} style={{ marginBottom: 18 }}><div className="progress-label"><strong>{machine.name}</strong><span>{machine.capacity} adet / vardiya</span></div><Progress label={`${machine.status} • skor`} value={machine.score} tone={machine.score < 70 ? "progress-orange" : "progress-lime"} /></div>)}</Card></div>
    <Card><div className="card-pad"><CardHeader title="Üretim emirleri" copy="Emir tamamlandığında reçeteye göre un stoktan düşülür (0,25 kg/adet). Tuz ve maya demo kapsamı dışıdır." action={<button className="button button-soft" disabled={!data.summary.activeOrders || Boolean(working)} onClick={() => call("Üretim tamamlama", "/api/demo/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "COMPLETE_ORDER" }) })}>Son emri tamamla</button>} /></div><div className="table-wrap"><table><thead><tr><th>Emir</th><th>Ürün</th><th>Makine</th><th>Sorumlu</th><th>İlerleme</th><th>Durum</th><th>Paketleme</th></tr></thead><tbody>{data.productionOrders.map((order) => <tr key={order.id}><td className="cell-title">{order.code}</td><td>{order.productName}</td><td>{order.machine}</td><td>{order.employeeName}</td><td style={{ minWidth: 160 }}><Progress label={`${order.completedQuantity}/${order.targetQuantity}`} value={order.targetQuantity ? order.completedQuantity / order.targetQuantity * 100 : 0} /></td><td><span className={statusClass(order.status)}>{order.status}</span></td><td>{order.packaged ? <span className="badge badge-green"><Check size={10} />Paketlendi</span> : order.status === "TAMAMLANDI" ? <span className="badge badge-orange">Paket bekliyor</span> : <span className="badge badge-gray">—</span>}</td></tr>)}</tbody></table></div></Card>
  </div>;
}

function PackagingScreen({ data, working, call }: ScreenProps) {
  const latest = data.packagingRuns[0];
  const next = data.summary.nextPackagable;
  const [waste, setWaste] = useState(0);
  const wasteInvalid = next ? waste < 0 || waste > next.quantity : false;
  return <div className="stack"><div className="grid grid-4"><Metric icon={Factory} value={String(data.summary.packagableOrders)} label="Paket bekleyen emir" delta={next ? `${next.code} • ${next.quantity} adet` : "Kuyruk boş"} /><Metric icon={Check} value={String(latest?.goodOutput ?? 0)} label="Son partide sağlam ürün" delta={`%${latest?.yieldRate ?? 0} verim`} /><Metric icon={AlertTriangle} value={String(latest?.wasteOutput ?? 0)} label="Son parti fire" delta={`%${latest?.wasteRate ?? 0}`} /><Metric icon={CircleDollarSign} value={money(latest?.loss ?? 0)} label="Tahmini kayıp" delta="Fire dahil" /></div>
    <div className="grid grid-3">{data.machines.map((machine) => <Card className="machine-card" key={machine.id}><div className="machine-head"><div className="machine-name">{machine.name}</div><span className={statusClass(machine.status)}>{machine.status}</span></div><div className="machine-score">{machine.score}<span style={{ fontSize: 14, color: "#81908a" }}>/100</span></div><div className="score-label">Bileşik makine skoru</div><div className="mini-stats"><div className="mini-stat"><strong>%{machine.yieldRate}</strong><span>Üretim verimi</span></div><div className="mini-stat"><strong>%{machine.capacityRate}</strong><span>Kapasite kullanımı</span></div></div></Card>)}</div>
    <Card><div className="card-pad"><CardHeader
      title="Paketleme partileri"
      copy={next ? `Sıradaki: ${next.code} • ${next.productName} • ${next.quantity} adet (üretim emrinden gelir)` : "Tamamlanmış ve henüz paketlenmemiş üretim emri yok."}
      action={<div className="inline-form">
        <label className="inline-field"><span>Fire (adet)</span><input aria-label="Fire adedi" className="input" type="number" min={0} max={next?.quantity ?? 0} value={waste} disabled={!next} onChange={(event) => setWaste(Math.max(0, Number(event.target.value) || 0))} /></label>
        <button className="button button-primary" disabled={!next || wasteInvalid || Boolean(working)} onClick={() => call("Paketleme", "/api/demo/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "CREATE_PACKAGE", wasteOutput: waste }) })}><PackageCheck size={14} />{next ? "Tamamlanan emri paketle" : "Paketlenecek emir yok"}</button>
      </div>}
    />
      {next ? wasteInvalid ? <div className="form-note error">Fire, üretilen {next.quantity} adedi aşamaz.</div> : <div className="form-note">Bu parti {next.quantity} adet üretimden {next.quantity - waste} sağlam ürün yazacak.</div>
        : <div className="form-note">Üretim ekranından bir emri tamamlayın; miktar buraya kendiliğinden gelir.</div>}
    </div><div className="table-wrap"><table><thead><tr><th>Parti</th><th>Kaynak emir</th><th>Makine</th><th>Toplam</th><th>Sağlam</th><th>Fire</th><th>Verim</th><th>Durum</th></tr></thead><tbody>{data.packagingRuns.map((run) => <tr key={run.id}><td className="cell-title">{run.code}</td><td className="cell-sub">{run.orderCode}</td><td>{run.machine}</td><td>{run.totalOutput}</td><td>{run.goodOutput}</td><td>{run.wasteOutput} • {money(run.loss)}</td><td style={{ minWidth: 150 }}><Progress label="Verim" value={run.yieldRate} tone={run.wasteRate > 5 ? "progress-orange" : "progress-lime"} /></td><td><span className={statusClass(run.status)}>{run.status}</span></td></tr>)}</tbody></table></div></Card>
  </div>;
}

function ShipmentScreen({ data, working, call }: ScreenProps) {
  const [customerId, setCustomerId] = useState(data.customers[0]?.id ?? "");
  const [quantity, setQuantity] = useState(10);
  const [unitPrice, setUnitPrice] = useState(12);
  const available = data.summary.availableStock;
  const total = quantity * unitPrice;
  const blocked = !customerId ? "Müşteri seçin."
    : quantity <= 0 ? "Miktar 0'dan büyük olmalı."
    : unitPrice <= 0 ? "Birim fiyat 0'dan büyük olmalı."
    : quantity > available ? `Mamul stoğu yetersiz. Kullanılabilir ${available} adet.`
    : null;

  return <div className="stack"><div className="grid grid-4"><Metric icon={Truck} value={String(data.shipments.length)} label="Toplam sevkiyat" delta="Bugün" /><Metric icon={PackageCheck} value={String(available)} label="Sevk edilebilir mamul" delta="Paketlemeden gelir" /><Metric icon={FileCheck2} value={String(data.invoices.length)} label="Bağlı fatura" delta="Sevkiyatla birlikte kesilir" /><Metric icon={Clock3} value={`%${data.efficiency.shipmentRate}`} label="Zamanında sevkiyat" delta="Operasyon" /></div>
    <div className="grid split-wide"><Card><div className="card-pad"><CardHeader title="Sevkiyat kuyruğu" copy="Her sevkiyat kaydıyla birlikte fatura kesilir" /></div><div className="table-wrap"><table><thead><tr><th>Sevkiyat</th><th>Müşteri</th><th>Ürün</th><th>Miktar</th><th>Tutar</th><th>Durum</th><th>Fatura</th></tr></thead><tbody>{data.shipments.map((shipment) => <tr key={shipment.id}><td className="cell-title">{shipment.code}</td><td>{shipment.customer}</td><td>{shipment.productName}</td><td>{shipment.quantity} adet</td><td>{money(shipment.total)}</td><td><span className={statusClass(shipment.status)}>{shipment.status}</span></td><td>{shipment.invoiceId ? <span className="badge badge-green"><Check size={10} />Oluştu</span> : <span className="badge badge-red"><X size={10} />Eksik</span>}</td></tr>)}</tbody></table></div></Card>
      <div className="stack">
        <Card className="card-pad"><CardHeader title="Sevkiyat ve fatura oluştur" copy="Değerler el ile girilir" action={<span className={available > 0 ? "badge badge-green" : "badge badge-orange"}>Kullanılabilir: {available} adet</span>} />
          <div className="stack">
            <div className="field"><label>Müşteri</label><select aria-label="Müşteri" className="input" value={customerId} onChange={(event) => setCustomerId(event.target.value)}>{data.customers.length ? data.customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>) : <option value="">Kayıtlı müşteri yok</option>}</select></div>
            <div className="form-grid">
              <div className="field"><label>Miktar (adet)</label><input aria-label="Sevkiyat miktarı" className="input" type="number" min={1} value={quantity} onChange={(event) => setQuantity(Math.max(0, Number(event.target.value) || 0))} /></div>
              <div className="field"><label>Birim fiyat (TL)</label><input aria-label="Birim fiyat" className="input" type="number" min={0} step="0.01" value={unitPrice} onChange={(event) => setUnitPrice(Math.max(0, Number(event.target.value) || 0))} /></div>
            </div>
            <div className="form-total"><span>Toplam tutar</span><strong>{money(total)}</strong></div>
            {blocked ? <div className="form-note error">{blocked}</div> : <div className="form-note">{quantity} adet × {money(unitPrice)} — kayıt sonrası fatura taslağı Faturalandırma ekranında görünür.</div>}
            <button className="button button-primary" disabled={Boolean(blocked) || Boolean(working)} onClick={() => call("Yeni sevkiyat", "/api/shipments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerId, quantity, unitPrice, dispatchNow: false }) })}><Truck size={14} />Sevkiyat oluştur ve fatura kes</button>
          </div>
        </Card>
        <Card className="card-pad"><CardHeader title="Rota görünümü" copy="Demo dağıtım planı" /><div style={{ height: 180, borderRadius: 13, background: "linear-gradient(145deg,#e8eee8,#dbe5df)", padding: 18, position: "relative", overflow: "hidden" }}><div style={{ position: "absolute", inset: 0, opacity: .45, backgroundImage: "radial-gradient(#829b92 1px, transparent 1px)", backgroundSize: "18px 18px" }} /><div style={{ position: "relative", display: "grid", gap: 22 }}><div className="alert"><div className="alert-icon"><Warehouse size={15} /></div><div><div className="alert-title">Fabrika</div><div className="alert-copy">Başlangıç • 10:00</div></div></div><div className="alert"><div className="alert-icon" style={{ background: "#e5f6ec", color: "#2d7850" }}><Truck size={15} /></div><div><div className="alert-title">{data.customers.map((customer) => customer.name).join(" → ") || "Rota planlanmadı"}</div><div className="alert-copy">Toplam {data.shipments.reduce((sum, shipment) => sum + shipment.quantity, 0)} adet planlı</div></div></div></div></div></Card>
        {data.alerts.slice(0, 2).map((alert) => <div className="alert" key={alert.title}><div className="alert-icon"><AlertTriangle size={15} /></div><div><div className="alert-title">{alert.title}</div><div className="alert-copy">{alert.detail}</div></div></div>)}
      </div>
    </div>
  </div>;
}

function InvoiceScreen({ data, working, call }: ScreenProps) {
  return <div className="stack"><div className="grid grid-4"><Metric icon={FileText} value={String(data.invoices.length)} label="Demo fatura" delta="Bugün" /><Metric icon={Mail} value={String(data.invoices.filter((i) => i.status === "EMAIL_SENT").length)} label="E-posta gönderildi" delta="n8n" /><Metric icon={CircleDollarSign} value={money(data.invoices.reduce((s, i) => s + i.total, 0))} label="Toplam fatura" delta="Demo" /><Metric icon={ShieldCheck} value={data.integrationConfig.liveEmailEnabled ? "Açık" : "Kilitli"} label="Canlı e-posta" delta={data.integrationConfig.emailConfigured ? "Alıcı hazır" : "Alıcı eksik"} /></div>
    <div className="grid split-wide"><Card><div className="card-pad"><CardHeader title="Fatura kayıtları" copy="Sevkiyat verisinden üretilir • yasal belge değildir" /></div><div className="table-wrap"><table><thead><tr><th>Fatura</th><th>Müşteri / alıcı</th><th>Sevkiyat</th><th>Miktar</th><th>Tutar</th><th>Durum</th><th>İşlem</th></tr></thead><tbody>{data.invoices.map((invoice) => <tr key={invoice.id}><td><div className="cell-title">{invoice.invoiceNumber}</div><div className="cell-sub">DEMO FATURA</div></td><td><div className="cell-title">{invoice.customer}</div><div className="cell-sub">{invoice.recipient.allowed ? invoice.recipient.masked : <span className="badge badge-orange">İzin listesinde değil</span>}</div></td><td>{invoice.shipmentCode}</td><td>{invoice.quantity} × {money(invoice.unitPrice)}</td><td><strong>{money(invoice.total)}</strong></td><td><span className={statusClass(invoice.delivery?.status || invoice.status)}>{invoice.delivery?.status || invoice.status}</span></td><td><div style={{ display: "flex", gap: 6 }}><a className="button button-outline" target="_blank" href={`/api/invoices/${invoice.id}/pdf?preview=1`}><FileText size={12} />PDF</a><button className="button button-primary" title={invoice.recipient.blockReason ?? undefined} disabled={Boolean(working) || invoice.delivery?.status === "SENT" || !invoice.recipient.allowed} onClick={() => call("Fatura e-postası", `/api/invoices/${invoice.id}/send`, { method: "POST" })}><Mail size={12} />Gönder</button></div></td></tr>)}</tbody></table></div></Card>
      <Card className="card-pad"><CardHeader title="Entegrasyon güvenliği" copy="Canlı gönderim iki koşulla açılır" /><div className="stack"><ConfigRow ok={data.integrationConfig.n8nConfigured} label="n8n webhook adresi" /><ConfigRow ok={data.integrationConfig.emailConfigured} label="İzin verilen alıcı listesi" /><ConfigRow ok={data.integrationConfig.liveEmailEnabled} label="LIVE_EMAIL_ENABLED" /><div className="alert"><div className="alert-icon"><ShieldCheck size={15} /></div><div><div className="alert-title">Alıcı izin listesi</div><div className="alert-copy">Alıcı müşteri kaydından okunur; izin listesinde olmayan adrese gönderim yapılmaz, yalnız PDF üretilir.</div></div></div><div className="alert"><div className="alert-icon"><ShieldCheck size={15} /></div><div><div className="alert-title">Mükerrer gönderim kilidi</div><div className="alert-copy">SENT durumundaki fatura tekrar otomatik gönderilmez.</div></div></div></div></Card>
    </div>
  </div>;
}

function ConfigRow({ ok, label }: { ok: boolean; label: string }) { return <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "11px 0", borderBottom: "1px solid #edf0ec" }}><span style={{ fontSize: 11, fontWeight: 750 }}>{label}</span><span className={ok ? "badge badge-green" : "badge badge-orange"}>{ok ? "Hazır" : "Bekliyor"}</span></div>; }

function FinanceScreen({ data }: { data: DashboardData }) {
  const chartData = [{ name: "Gelir", value: data.summary.income, color: "#1c574a" }, { name: "Gider", value: data.summary.expenses, color: "#ff9b57" }, { name: "Sonuç", value: Math.max(0, data.summary.operationalResult), color: "#8bbd39" }];
  return <div className="stack"><div className="grid grid-4"><Metric icon={CircleDollarSign} value={money(data.summary.income)} label="Operasyonel gelir" delta="Fatura bazlı" /><Metric icon={ArrowRight} value={money(data.summary.expenses)} label="Toplam gider" delta="Gün sonu" /><Metric icon={Gauge} value={money(data.summary.operationalResult)} label="Operasyonel sonuç" delta="Muhasebe değildir" /><Metric icon={AlertTriangle} value={money(data.summary.fireLoss)} label="Fire kaybı" delta="Bilgi amaçlı" /></div>
    <div className="grid split-wide"><Card className="card-pad"><CardHeader title="Gün sonu özeti" copy="Operasyonel görünüm • KDV ve resmî muhasebe dışıdır" /><div className="chart-box"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} barSize={48}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ece8" /><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10 }} /><YAxis axisLine={false} tickLine={false} tick={{ fontSize: 9 }} /><Tooltip formatter={(value) => money(Number(value))} /><Bar dataKey="value" radius={[8,8,0,0]}>{chartData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}</Bar></BarChart></ResponsiveContainer></div></Card>
      <Card className="card-pad"><CardHeader title="Kaçak ve anomali gözlemi" copy="Açıklanabilir kural tabanlı kontroller" />{data.alerts.length ? <div className="stack">{data.alerts.map((alert) => <div className="alert" key={alert.title + alert.detail}><div className="alert-icon"><AlertTriangle size={15} /></div><div><div className="alert-title">{alert.title}</div><div className="alert-copy">{alert.detail}</div></div></div>)}</div> : <div className="empty">Aktif uyarı bulunmuyor.</div>}</Card></div>
    <Card><div className="card-pad"><CardHeader title="Gider kırılımı" /></div><div className="table-wrap"><table><thead><tr><th>Kategori</th><th>Açıklama</th><th>Tarih</th><th>Tutar</th></tr></thead><tbody>{data.expenses.map((expense) => <tr key={expense.id}><td><span className="badge badge-gray">{expense.category}</span></td><td className="cell-title">{expense.description}</td><td>{new Date(expense.date).toLocaleDateString("tr-TR")}</td><td><strong>{money(expense.amount)}</strong></td></tr>)}</tbody></table></div></Card>
  </div>;
}

function PersonnelScreen({ data }: { data: DashboardData }) {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(data.employees[0]?.id ?? "");
  const selectedEmployee = data.employees.find((employee) => employee.id === selectedEmployeeId) ?? data.employees[0];

  if (!selectedEmployee) return <Card className="empty">Kayıtlı personel bulunmuyor.</Card>;

  return <div className="stack">
    <div className="grid grid-4">
      <Metric icon={UsersRound} value={String(data.employees.length)} label="Aktif personel" delta="Bugün" />
      <Metric icon={Clock3} value={`${Math.round(data.employees.reduce((sum, employee) => sum + employee.productiveMinutes, 0) / 60)} sa`} label="Üretken süre" delta="Toplam" />
      <Metric icon={Activity} value={`%${data.efficiency.staffAverage}`} label="Ortalama performans" delta="Vardiya" />
      <Metric icon={CalendarDays} value={String(data.employees.reduce((sum, employee) => sum + employee.remainingLeave, 0))} label="Kalan izin / gün" delta="Toplam" />
    </div>

    <div className="personnel-workspace">
      <Card className="personnel-directory">
        <CardHeader title="Personel listesi" copy="Detayları görüntülemek için personel seçin" action={<span className="badge badge-green">{data.employees.length} kayıt</span>} />
        <div className="personnel-tabs" role="tablist" aria-label="Personel listesi">
          {data.employees.map((employee) => (
            <button
              className={`personnel-tab ${employee.id === selectedEmployee.id ? "active" : ""}`}
              id={`employee-tab-${employee.id}`}
              key={employee.id}
              onClick={() => setSelectedEmployeeId(employee.id)}
              role="tab"
              aria-controls={`employee-panel-${employee.id}`}
              aria-selected={employee.id === selectedEmployee.id}
              type="button"
            >
              <span className="avatar">{employee.initials}</span>
              <span className="personnel-tab-copy">
                <strong>{employee.name}</strong>
                <small>{employee.role}</small>
                <span>{employee.department}</span>
              </span>
              <span className={statusClass(employee.status)}>{employee.status}</span>
            </button>
          ))}
        </div>
      </Card>

      <div
        className="stack"
        id={`employee-panel-${selectedEmployee.id}`}
        role="tabpanel"
        aria-labelledby={`employee-tab-${selectedEmployee.id}`}
      >
        <Card className="personnel-profile">
          <div className="personnel-profile-head">
            <div className="personnel-profile-avatar">{selectedEmployee.initials}</div>
            <div>
              <div className="page-kicker">PERSONEL PROFİLİ</div>
              <h2>{selectedEmployee.name}</h2>
              <p>{selectedEmployee.role} • {selectedEmployee.department}</p>
            </div>
            <span className={statusClass(selectedEmployee.status)}>{selectedEmployee.status}</span>
          </div>
          <div className="personnel-profile-meta">
            <div><span>İşe başlangıç</span><strong>{new Date(selectedEmployee.startDate).toLocaleDateString("tr-TR")}</strong></div>
            <div><span>Son vardiya kaydı</span><strong>{selectedEmployee.workDate ? new Date(selectedEmployee.workDate).toLocaleDateString("tr-TR") : "Kayıt yok"}</strong></div>
            <div><span>Planlanan vardiya</span><strong>{selectedEmployee.scheduledMinutes} dk</strong></div>
          </div>
        </Card>

        <div className="grid grid-4 personnel-metrics">
          <Metric icon={CalendarDays} value={`${selectedEmployee.remainingLeave} gün`} label="Kalan izin" delta={`${selectedEmployee.leaveUsed}/${selectedEmployee.leaveAllowance} kullanıldı`} />
          <Metric icon={Gauge} value={`%${selectedEmployee.productivity}`} label="Üretkenlik" delta="Mola hariç" />
          <Metric icon={Activity} value={`%${selectedEmployee.performance}`} label="Performans" delta="420 dk hedef" />
          <Metric icon={Clock3} value={`${selectedEmployee.productiveMinutes} dk`} label="Üretken çalışma" delta={`+${selectedEmployee.overtimeMinutes} dk mesai`} />
        </div>

        <div className="grid grid-2">
          <Card className="card-pad">
            <CardHeader title="Vardiya metrikleri" copy="Seçili personelin son çalışma kaydı" />
            <div className="person-shift-grid">
              <div className="person-shift-stat"><span>Üretken süre</span><strong>{selectedEmployee.productiveMinutes} dk</strong></div>
              <div className="person-shift-stat"><span>Mola</span><strong>{selectedEmployee.breakMinutes} dk</strong></div>
              <div className="person-shift-stat"><span>Çalışılmayan süre</span><strong>{selectedEmployee.inactiveMinutes} dk</strong></div>
              <div className="person-shift-stat"><span>Fazla mesai</span><strong>{selectedEmployee.overtimeMinutes} dk</strong></div>
            </div>
            <div className="person-progress-stack">
              <Progress label="Üretkenlik" value={selectedEmployee.productivity} tone={selectedEmployee.productivity >= 85 ? "progress-lime" : ""} />
              <Progress label="Performans" value={selectedEmployee.performance} tone={selectedEmployee.performance >= 90 ? "progress-lime" : ""} />
            </div>
            <p className="metric-note">Üretkenlik, mola hariç kullanılabilir süreye; performans ise vardiyadaki 420 dakikalık üretken süre hedefine göre hesaplanır.</p>
          </Card>

          <Card className="card-pad">
            <CardHeader title="İzin bilgileri" copy="Seçili personelle ilişkili yıllık izin görünümü" />
            <div className="leave-balance">
              <div><strong>{selectedEmployee.remainingLeave}</strong><span>kalan gün</span></div>
              <div><strong>{selectedEmployee.leaveUsed}</strong><span>kullanılan gün</span></div>
              <div><strong>{selectedEmployee.leaveAllowance}</strong><span>toplam hak</span></div>
            </div>
            <Progress label="Kullanılan izin oranı" value={selectedEmployee.leaveAllowance ? selectedEmployee.leaveUsed / selectedEmployee.leaveAllowance * 100 : 0} tone="progress-orange" />
            {selectedEmployee.leaveRecords.length ? <div className="leave-records">{selectedEmployee.leaveRecords.map((record) => <div className="leave-record" key={record.id}><div><strong>{record.type}</strong><span>{new Date(record.startDate).toLocaleDateString("tr-TR")} – {new Date(record.endDate).toLocaleDateString("tr-TR")}</span></div><span className={statusClass(record.status)}>{record.status}</span></div>)}</div> : <div className="empty compact">Kayıtlı izin talebi bulunmuyor.</div>}
          </Card>
        </div>
      </div>
    </div>
  </div>;
}

function EfficiencyScreen({ data }: { data: DashboardData }) {
  const scores = [{ name: "Makine", value: data.efficiency.machineAverage, color: "#1d5a4c" }, { name: "Personel", value: data.efficiency.staffAverage, color: "#4c7dff" }, { name: "Malzeme", value: data.efficiency.materialEfficiency, color: "#ff9b57" }, { name: "Sevkiyat", value: data.efficiency.shipmentRate, color: "#8bbd39" }];
  return <div className="stack"><Card className="hero-score"><div className="page-kicker" style={{ color: "#99b8ae" }}>GENEL İŞLETME VERİMLİLİĞİ</div><div className="hero-score-value">{data.efficiency.businessScore}</div><div className="hero-score-label">100 üzerinden bileşik skor • bugünkü operasyon</div><div className="formula">Formül: %35 makine ortalaması + %25 personel ortalaması + %20 malzeme verimi + %20 zamanında sevkiyat. Skorun altında ham metrikler ayrıca gösterilir.</div></Card>
    <div className="grid grid-4">{scores.map((score) => <Card className="metric" key={score.name}><div className="metric-icon" style={{ background: `${score.color}18`, color: score.color }}><Gauge size={17} /></div><div className="metric-value">{score.value}</div><div className="metric-label">{score.name} skoru</div><div style={{ marginTop: 12 }}><Progress label="100 üzerinden" value={score.value} /></div></Card>)}</div>
    <div className="grid split-wide"><Card className="card-pad"><CardHeader title="Haftalık verimlilik eğilimi" copy="Makine, personel ve genel işletme karşılaştırması" /><div className="chart-box"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.efficiency.trend}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8ece8" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 10 }} /><YAxis domain={[60, 100]} axisLine={false} tickLine={false} tick={{ fontSize: 9 }} /><Tooltip /><Line type="monotone" dataKey="machine" name="Makine" stroke="#1d5a4c" strokeWidth={3} dot={{ r: 3 }} /><Line type="monotone" dataKey="staff" name="Personel" stroke="#4c7dff" strokeWidth={3} dot={{ r: 3 }} /><Line type="monotone" dataKey="business" name="İşletme" stroke="#ff9b57" strokeWidth={3} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div></Card>
      <Card className="card-pad"><CardHeader title="Makine sıralaması" copy="%60 verim + %40 kapasite" />{data.machines.map((machine, index) => <div key={machine.id} style={{ display: "grid", gridTemplateColumns: "28px 1fr 42px", alignItems: "center", gap: 10, marginBottom: 17 }}><div className="avatar" style={{ width: 28, height: 28, borderRadius: 8 }}>{index + 1}</div><div><div className="progress-label"><strong>{machine.name}</strong><span>{machine.status}</span></div><div className="progress"><div className="progress-bar" style={{ width: `${machine.score}%` }} /></div></div><strong style={{ fontSize: 14, textAlign: "right" }}>{machine.score}</strong></div>)}</Card></div>
  </div>;
}
