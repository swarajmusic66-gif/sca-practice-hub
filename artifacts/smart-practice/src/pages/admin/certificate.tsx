import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useLocation, useRoute } from "wouter";
import { format } from "date-fns";
import { ArrowLeft, Download, Printer } from "lucide-react";
import { useGetMe, useGetStudentCertificate, getGetStudentCertificateQueryKey, useGetMyCertificate, getGetMyCertificateQueryKey, type CertificateData } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";

// Layout taken from ANJALI.pptx. All positions are the slide's EMU values.
const PAGE_W = 7556500;
const PAGE_H = 10693400;
const pt = (emu: number) => `${emu / 12700}pt`;
const asset = (file: string) => `${import.meta.env.BASE_URL}certificate/${file}`;
const box = (x: number, y: number, w: number, h: number, transform?: string): CSSProperties => ({
  position: "absolute", left: pt(x), top: pt(y), width: pt(w), height: pt(h), transform, maxWidth: "none",
});

const NAVY = "#1B2D59";
const GOLD = "#8B5E16";
const YOUNGEST = "'Cert Youngest Serif', serif";
const SEASONS = "'Cert Seasons', serif";
const SAUCE = "'Cert Open Sauce', sans-serif";

const css = `
@font-face { font-family: 'Cert Youngest Serif'; src: url('${asset("the-youngest-serif.ttf")}'); }
@font-face { font-family: 'Cert Seasons'; src: url('${asset("the-seasons-bold.ttf")}'); }
@font-face { font-family: 'Cert Open Sauce'; src: url('${asset("open-sauce.ttf")}'); }
@media print {
  @page { size: ${pt(PAGE_W)} ${pt(PAGE_H)}; margin: 0; }
  html, body { margin: 0 !important; padding: 0 !important; background: none !important; }
  .certificate-screen { padding: 0 !important; min-height: 0 !important; background: none !important; }
  .certificate-page { zoom: 1 !important; box-shadow: none !important; margin: 0 !important; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`;

function Text(props: { x: number; y: number; w: number; size: number; line: number; spacing?: number; font: string; color?: string; bold?: boolean; nowrap?: boolean; dy: number; children: React.ReactNode }) {
  return (
    <div style={{
      position: "absolute", left: pt(props.x), top: `calc(${pt(props.y)} + ${props.dy}pt)`, width: pt(props.w), textAlign: "center",
      fontFamily: props.font, fontSize: `${props.size}pt`, lineHeight: `${props.line}pt`,
      letterSpacing: `${props.spacing ?? 0}pt`, color: props.color ?? NAVY, fontWeight: props.bold ? 700 : 400,
      whiteSpace: props.nowrap ? "nowrap" : "normal",
    }}>{props.children}</div>
  );
}

/** Shrinks only names too long to fit on the name line. */
function FittedName({ name }: { name: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const fit = () => {
      const el = ref.current;
      if (!el) return;
      const max = (5553628 / 12700) * (4 / 3); // name line width in CSS px
      setScale((current) => Math.min(1, (max * current) / el.offsetWidth));
    };
    document.fonts.ready.then(fit);
  }, [name]);
  return <span ref={ref} style={{ fontSize: `${40 * scale}pt` }}>{name}</span>;
}

function Certificate({ data }: { data: CertificateData }) {
  const line = (x: number, y: number, w: number, weight: number) =>
    <div style={{ position: "absolute", left: pt(x), top: pt(y - weight / 2), width: pt(w), height: pt(weight), background: GOLD }} />;
  const vertical = (x: number) =>
    <div style={{ position: "absolute", left: pt(x - 9525), top: pt(1364700), width: pt(19050), height: pt(8990917), background: GOLD }} />;

  return (
    <>
      {/* paper texture: slide rotates it 90 degrees and bleeds it past the edges */}
      <div style={box(-1566000, 1566000, 10692000, 7560000, "rotate(90deg)")}>
        <img src={asset("paper.jpg")} alt="" style={{ position: "absolute", left: "-4.634%", top: "-1.511%", width: "109.268%", height: "103.022%", maxWidth: "none" }} />
      </div>
      {vertical(325144)}
      {vertical(7234856)}
      <img src={asset("corner-art.svg")} alt="" style={box(-920223, 7553232, 3443210, 3240921, "rotate(-90deg) scaleY(-1)")} />
      {line(971006, 8537791, 1765997, 9525)}
      <img src={asset("corner-art.svg")} alt="" style={box(5037013, 7553232, 3443210, 3240921, "rotate(-90deg)")} />
      {line(4822998, 8537791, 1765997, 9525)}
      {line(1003186, 5668055, 5553628, 9525)}
      <img src={asset("medal.svg")} alt="" style={box(3137807, 8039538, 1284385, 1633558)} />
      <img src={asset("medal-mark.svg")} alt="" style={box(3511867, 8419091, 536265, 536265)} />
      {line(1309670, 373275, 4940661, 19050)}
      <img src={asset("frame-corner.svg")} alt="" style={box(317524, 361845, 924432, 924432)} />
      <img src={asset("frame-corner.svg")} alt="" style={box(6318044, 361845, 924432, 924432, "scaleX(-1)")} />

      <Text x={1898260} y={682073} w={3763479} size={34.99} line={48.99} spacing={8.46} dy={6} font={YOUNGEST}>SHREYAS</Text>
      <Text x={1898260} y={1298025} w={3763479} size={15.99} line={22.39} spacing={3.19} dy={4.5} font={SEASONS} bold>COMPUTER ACADEMY</Text>
      <Text x={801382} y={2317558} w={6048000} size={62.46} line={87.45} spacing={3.12} dy={11.25} font={YOUNGEST} nowrap>CERTIFICATE</Text>
      <Text x={1048568} y={3321981} w={5553628} size={22.56} line={31.58} spacing={8.07} dy={4} font={SAUCE} color={GOLD} nowrap>OF COMPLETION </Text>
      <Text x={1564553} y={4416868} w={4430893} size={12} line={16.79} spacing={0.72} dy={1.5} font={SAUCE}>THIS IS TO CERTIFY THAT</Text>
      <Text x={712569} y={4753973} w={6131363} size={40} line={67.19} dy={14} font={YOUNGEST} color="#242424" nowrap>
        <FittedName name={data.fullName} />
      </Text>
      <Text x={574220} y={6168118} w={6408060} size={14} line={16.79} spacing={0.72} dy={1.5} font={SAUCE}>
        <div>has successfully completed the <b>{data.courseName} </b>course With <b>{Math.round(data.percentage)}% </b>at Shreyas Computer Academy</div>
        <div>&nbsp;</div>
        <div>Given on {format(new Date(data.completedAt), "MMM d, yyyy").toUpperCase()}</div>
      </Text>
      <Text x={846763} y={8584955} w={2026929} size={12.99} line={18.19} dy={3.75} font={YOUNGEST}>STAMP</Text>
      <Text x={4698755} y={8584955} w={2026929} size={12.99} line={18.19} dy={3.75} font={YOUNGEST}>NAYAN JAWALKAR</Text>
      <Text x={4829221} y={8827742} w={1765997} size={10} line={14} spacing={0.39} dy={2.25} font={SAUCE} nowrap>ACADEMY DIRECTOR</Text>
    </>
  );
}

const fitZoom = () => Math.min(1, (window.innerWidth - 32) / (PAGE_W / 9525));

function CertificateView({ data, error, backHref }: { data?: CertificateData; error: unknown; backHref: string }) {
  const [zoom, setZoom] = useState(fitZoom);
  const [ready, setReady] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const autoPrinted = useRef(false);

  useEffect(() => {
    const onResize = () => setZoom(fitZoom());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Wait for fonts and artwork, so nothing is missing from the printout.
  useEffect(() => {
    if (!data || !pageRef.current) return;
    const images = Array.from(pageRef.current.querySelectorAll("img"));
    Promise.all([
      document.fonts.load("12pt 'Cert Youngest Serif'"),
      document.fonts.load("12pt 'Cert Seasons'"),
      document.fonts.load("12pt 'Cert Open Sauce'"),
      ...images.map((img) => img.decode().catch(() => {})),
    ]).then(() => document.fonts.ready).then(() => requestAnimationFrame(() => setReady(true)));
  }, [data]);

  // The browser uses the page title as the PDF file name.
  useEffect(() => {
    if (!data) return;
    const previous = document.title;
    document.title = `Certificate - ${data.fullName}`;
    return () => { document.title = previous; };
  }, [data]);

  useEffect(() => {
    if (ready && !autoPrinted.current && new URLSearchParams(window.location.search).has("print")) {
      autoPrinted.current = true;
      window.print();
    }
  }, [ready]);

  return (
    <div className="certificate-screen min-h-screen bg-muted/30 p-4">
      <style>{css}</style>
      <div className="print:hidden flex flex-wrap items-center justify-center gap-2 mb-4">
        <Button variant="outline" asChild><Link href={backHref}><ArrowLeft className="h-4 w-4 mr-2" />Back</Link></Button>
        <Button onClick={() => window.print()} disabled={!ready}><Printer className="h-4 w-4 mr-2" />Print Certificate</Button>
        <Button onClick={() => window.print()} disabled={!ready}><Download className="h-4 w-4 mr-2" />Save as PDF</Button>
        <p className="w-full text-center text-xs text-muted-foreground">To save a PDF, choose "Save as PDF" as the destination in the print window.</p>
      </div>
      {!!error && <p className="print:hidden text-center text-destructive">{(error as { data?: { error?: string } }).data?.error ?? "Could not load the certificate"}</p>}
      {data && (
        <div ref={pageRef} className="certificate-page mx-auto shadow-lg" style={{ position: "relative", overflow: "hidden", width: pt(PAGE_W), height: pt(PAGE_H), zoom, textRendering: "geometricPrecision" }}>
          <Certificate data={data} />
        </div>
      )}
    </div>
  );
}

/** Sends anyone without the required role back to the login page. */
function useRole(role: "admin" | "student") {
  const [, setLocation] = useLocation();
  const { data: user, isLoading } = useGetMe();
  const allowed = user?.role === role;
  useEffect(() => {
    if (!isLoading && !allowed) setLocation("/login");
  }, [isLoading, allowed, setLocation]);
  return allowed;
}

export default function AdminCertificate() {
  const [, params] = useRoute("/admin/certificate/:id");
  const id = Number(params?.id);
  const allowed = useRole("admin");
  const { data, error } = useGetStudentCertificate(id, {
    query: { queryKey: getGetStudentCertificateQueryKey(id), enabled: allowed, retry: false },
  });
  return allowed ? <CertificateView data={data} error={error} backHref="/admin/students" /> : null;
}

export function StudentCertificate() {
  const allowed = useRole("student");
  const { data, error } = useGetMyCertificate({
    query: { queryKey: getGetMyCertificateQueryKey(), enabled: allowed, retry: false, staleTime: 0 },
  });
  return allowed ? <CertificateView data={data} error={error} backHref="/dashboard" /> : null;
}
