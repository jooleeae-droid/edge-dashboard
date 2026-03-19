import { useState, useMemo, useEffect, useRef } from "react";

const PROJECTS = [
  { id: 1, name: "acme-corp.com", env: "Production", framework: "Next.js" },
  { id: 2, name: "bluestone.io", env: "Production", framework: "WordPress" },
  { id: 3, name: "freshmarket.co", env: "Production", framework: "Next.js" },
  { id: 4, name: "novastudio.design", env: "Production", framework: "Nuxt" },
];

function generateTimeSeries(points, base2xx, base3xx, base4xx, base5xx, hasSpikeAt) {
  return Array.from({ length: points }, (_, i) => {
    const isSpike = hasSpikeAt && Math.abs(i - hasSpikeAt) < 2;
    return {
      i,
      "2xx": Math.max(0, Math.round(base2xx + (Math.random() - 0.5) * base2xx * 0.4 + (isSpike ? base2xx * 1.5 : 0))),
      "3xx": Math.max(0, Math.round(base3xx + (Math.random() - 0.5) * base3xx * 0.6 + (isSpike ? base3xx * 2 : 0))),
      "4xx": Math.max(0, Math.round(base4xx + (Math.random() - 0.5) * base4xx * 0.8 + (isSpike ? base4xx * 3 : 0))),
      "5xx": Math.max(0, Math.round(base5xx + (Math.random() - 0.5) * base5xx * 0.9 + (isSpike ? base5xx * 4 : 0))),
    };
  });
}

function generateCacheRateSeries(points, baseRate, deployPoint) {
  return Array.from({ length: points }, (_, i) => {
    // For project with deploy marker, drop cache rate around deploy point then recover
    if (deployPoint) {
      const distFromDeploy = Math.abs(i - deployPoint);
      if (distFromDeploy <= 3) {
        // Drop to ~60% at deploy point
        const dropAmount = (3 - distFromDeploy) * 12; // Max drop of ~36%
        return Math.max(60, Math.round(baseRate - dropAmount + (Math.random() - 0.5) * 3));
      } else if (i > deployPoint && i <= deployPoint + 6) {
        // Recovery period after deploy
        const recoveryProgress = (i - deployPoint - 3) / 3; // 0 to 1
        const recovered = 60 + (baseRate - 60) * recoveryProgress;
        return Math.round(recovered + (Math.random() - 0.5) * 2);
      }
    }
    // Normal variation
    return Math.round(baseRate + (Math.random() - 0.5) * 3);
  });
}

const ROUTE_SPECIFIC_CODES = {
  1: [
    { "2xx_codes": [{ code: 200, count: 1180, label: "OK" }, { code: 204, count: 20, label: "No Content" }], "3xx_codes": [{ code: 301, count: 18, label: "Moved Permanently" }, { code: 302, count: 12, label: "Found" }], "4xx_codes": [{ code: 404, count: 7, label: "Not Found" }, { code: 400, count: 3, label: "Bad Request" }], "5xx_codes": [] },
    { "2xx_codes": [{ code: 200, count: 980, label: "OK" }], "3xx_codes": [], "4xx_codes": [], "5xx_codes": [] },
    { "2xx_codes": [{ code: 200, count: 410, label: "OK" }, { code: 201, count: 14, label: "Created" }], "3xx_codes": [{ code: 304, count: 10, label: "Not Modified" }], "4xx_codes": [{ code: 422, count: 3, label: "Unprocessable Entity" }, { code: 400, count: 1, label: "Bad Request" }], "5xx_codes": [{ code: 500, count: 2, label: "Internal Server Error" }] },
    { "2xx_codes": [{ code: 200, count: 275, label: "OK" }], "3xx_codes": [{ code: 301, count: 4, label: "Moved Permanently" }], "4xx_codes": [{ code: 404, count: 1, label: "Not Found" }], "5xx_codes": [] },
    { "2xx_codes": [{ code: 200, count: 174, label: "OK" }, { code: 201, count: 10, label: "Created" }], "3xx_codes": [], "4xx_codes": [{ code: 401, count: 3, label: "Unauthorized" }, { code: 403, count: 1, label: "Forbidden" }], "5xx_codes": [{ code: 500, count: 2, label: "Internal Server Error" }] },
    { "2xx_codes": [{ code: 200, count: 91, label: "OK" }], "3xx_codes": [], "4xx_codes": [{ code: 400, count: 1, label: "Bad Request" }, { code: 429, count: 1, label: "Too Many Requests" }], "5xx_codes": [{ code: 503, count: 2, label: "Service Unavailable" }] },
  ],
  2: [
    { "2xx_codes": [{ code: 200, count: 506, label: "OK" }, { code: 204, count: 20, label: "No Content" }], "3xx_codes": [{ code: 301, count: 20, label: "Moved Permanently" }, { code: 302, count: 10, label: "Found" }], "4xx_codes": [{ code: 404, count: 5, label: "Not Found" }, { code: 403, count: 3, label: "Forbidden" }], "5xx_codes": [{ code: 502, count: 4, label: "Bad Gateway" }, { code: 503, count: 2, label: "Service Unavailable" }] },
    { "2xx_codes": [{ code: 200, count: 318, label: "OK" }], "3xx_codes": [{ code: 304, count: 2, label: "Not Modified" }], "4xx_codes": [], "5xx_codes": [] },
    { "2xx_codes": [{ code: 200, count: 192, label: "OK" }], "3xx_codes": [], "4xx_codes": [{ code: 401, count: 6, label: "Unauthorized" }, { code: 403, count: 4, label: "Forbidden" }], "5xx_codes": [{ code: 502, count: 5, label: "Bad Gateway" }, { code: 500, count: 3, label: "Internal Server Error" }] },
    { "2xx_codes": [{ code: 200, count: 84, label: "OK" }], "3xx_codes": [{ code: 301, count: 4, label: "Moved Permanently" }], "4xx_codes": [], "5xx_codes": [] },
    { "2xx_codes": [{ code: 200, count: 56, label: "OK" }], "3xx_codes": [], "4xx_codes": [{ code: 401, count: 1, label: "Unauthorized" }, { code: 403, count: 1, label: "Forbidden" }], "5xx_codes": [{ code: 502, count: 2, label: "Bad Gateway" }] },
  ],
  3: [
    { "2xx_codes": [{ code: 200, count: 3150, label: "OK" }], "3xx_codes": [{ code: 301, count: 30, label: "Moved Permanently" }, { code: 302, count: 10, label: "Found" }], "4xx_codes": [{ code: 404, count: 10, label: "Not Found" }], "5xx_codes": [] },
    { "2xx_codes": [{ code: 200, count: 1790, label: "OK" }], "3xx_codes": [{ code: 304, count: 8, label: "Not Modified" }], "4xx_codes": [{ code: 404, count: 2, label: "Not Found" }], "5xx_codes": [] },
    { "2xx_codes": [{ code: 200, count: 900, label: "OK" }, { code: 201, count: 16, label: "Created" }], "3xx_codes": [], "4xx_codes": [{ code: 400, count: 1, label: "Bad Request" }, { code: 422, count: 1, label: "Unprocessable Entity" }], "5xx_codes": [{ code: 500, count: 2, label: "Internal Server Error" }] },
    { "2xx_codes": [{ code: 200, count: 635, label: "OK" }], "3xx_codes": [{ code: 301, count: 4, label: "Moved Permanently" }], "4xx_codes": [{ code: 404, count: 1, label: "Not Found" }], "5xx_codes": [] },
    { "2xx_codes": [{ code: 200, count: 580, label: "OK" }], "3xx_codes": [], "4xx_codes": [], "5xx_codes": [] },
  ],
  4: [
    { "2xx_codes": [{ code: 200, count: 315, label: "OK" }], "3xx_codes": [{ code: 301, count: 4, label: "Moved Permanently" }], "4xx_codes": [{ code: 404, count: 1, label: "Not Found" }], "5xx_codes": [] },
    { "2xx_codes": [{ code: 200, count: 178, label: "OK" }], "3xx_codes": [{ code: 304, count: 2, label: "Not Modified" }], "4xx_codes": [], "5xx_codes": [] },
    { "2xx_codes": [{ code: 200, count: 90, label: "OK" }], "3xx_codes": [], "4xx_codes": [], "5xx_codes": [] },
    { "2xx_codes": [{ code: 200, count: 42, label: "OK" }], "3xx_codes": [{ code: 302, count: 2, label: "Found" }], "4xx_codes": [{ code: 404, count: 1, label: "Not Found" }], "5xx_codes": [] },
  ],
};

const PROJECT_DATA = {
  1: {
    "1h": generateTimeSeries(30,18,4,1,0.3,15),
    "12h": generateTimeSeries(48,22,5,2,0.5,25),
    "24h": generateTimeSeries(48,20,4,2,0.5,30),
    "7d": generateTimeSeries(56,25,5,2,0.5,35),
    cacheHit: 97,
    cacheRateTimeSeries: {
      "1h": generateCacheRateSeries(30, 97, 22),
      "12h": generateCacheRateSeries(48, 97, 30),
      "24h": generateCacheRateSeries(48, 97, 35),
      "7d": generateCacheRateSeries(56, 97, 40),
    },
    hostingProvider:"vercel",
    dominant5xx:"500 Internal Server Error",
    routes: [
      { path: "/", requests: 1240, cached: 100, "2xx": 1200, "3xx": 30, "4xx": 10, "5xx": 0 },
      { path: "/assets/main-Bx2.js", requests: 980, cached: 100, "2xx": 980, "3xx": 0, "4xx": 0, "5xx": 0 },
      { path: "/api/products", requests: 430, cached: 65, "2xx": 424, "3xx": 10, "4xx": 4, "5xx": 2 },
      { path: "/blog/[slug]", requests: 280, cached: 98, "2xx": 275, "3xx": 4, "4xx": 1, "5xx": 0 },
      { path: "/api/auth", requests: 190, cached: 85, "2xx": 184, "3xx": 0, "4xx": 4, "5xx": 2 },
      { path: "/checkout", requests: 95, cached: 92, "2xx": 91, "3xx": 0, "4xx": 2, "5xx": 2 }
    ],
    deployments: [{ label: "v2.4.1", point: 22 }]
  },
  2: {
    "1h": generateTimeSeries(30,8,6,3,0.5,18),
    "12h": generateTimeSeries(48,10,7,4,1,18),
    "24h": generateTimeSeries(48,9,6,3,1,18),
    "7d": generateTimeSeries(56,11,7,4,1,18),
    cacheHit: 61,
    cacheRateTimeSeries: {
      "1h": generateCacheRateSeries(30, 61, 18),
      "12h": generateCacheRateSeries(48, 61, 18),
      "24h": generateCacheRateSeries(48, 61, 18),
      "7d": generateCacheRateSeries(56, 61, 18),
    },
    hostingProvider:"pantheon",
    dominant5xx:"502 Bad Gateway",
    routes: [{ path: "/", requests: 540, cached: 85, "2xx": 526, "3xx": 30, "4xx": 8, "5xx": 6 },{ path: "/wp-content/themes/bs", requests: 320, cached: 98, "2xx": 318, "3xx": 2, "4xx": 0, "5xx": 0 },{ path: "/wp-json/wp/v2/posts", requests: 210, cached: 20, "2xx": 192, "3xx": 0, "4xx": 10, "5xx": 8 },{ path: "/contact", requests: 88, cached: 70, "2xx": 84, "3xx": 4, "4xx": 0, "5xx": 0 },{ path: "/wp-admin", requests: 60, cached: 0, "2xx": 56, "3xx": 0, "4xx": 2, "5xx": 2 }],
    deployments: [{ label: "plugin update", point: 18 }]
  },
  3: {
    "1h": generateTimeSeries(30,35,8,2,0,null),
    "12h": generateTimeSeries(48,40,9,3,0,null),
    "24h": generateTimeSeries(48,38,8,2,0,null),
    "7d": generateTimeSeries(56,42,10,3,0.3,18),
    cacheHit: 99,
    cacheRateTimeSeries: {
      "1h": generateCacheRateSeries(30, 99, null),
      "12h": generateCacheRateSeries(48, 99, null),
      "24h": generateCacheRateSeries(48, 99, null),
      "7d": generateCacheRateSeries(56, 99, null),
    },
    hostingProvider:"vercel",
    dominant5xx:"500 Internal Server Error",
    routes: [{ path: "/", requests: 3200, cached: 100, "2xx": 3150, "3xx": 40, "4xx": 10, "5xx": 0 },{ path: "/products", requests: 1800, cached: 99, "2xx": 1790, "3xx": 8, "4xx": 2, "5xx": 0 },{ path: "/api/cart", requests: 920, cached: 0, "2xx": 916, "3xx": 0, "4xx": 2, "5xx": 2 },{ path: "/search", requests: 640, cached: 88, "2xx": 635, "3xx": 4, "4xx": 1, "5xx": 0 },{ path: "/assets/bundle.js", requests: 580, cached: 100, "2xx": 580, "3xx": 0, "4xx": 0, "5xx": 0 }],
    deployments: []
  },
  4: {
    "1h": generateTimeSeries(30,6,2,1,0,null),
    "12h": generateTimeSeries(48,7,2,1,0,null),
    "24h": generateTimeSeries(48,6,2,1,0,null),
    "7d": generateTimeSeries(56,7,3,1,0,null),
    cacheHit: 94,
    cacheRateTimeSeries: {
      "1h": generateCacheRateSeries(30, 94, null),
      "12h": generateCacheRateSeries(48, 94, null),
      "24h": generateCacheRateSeries(48, 94, null),
      "7d": generateCacheRateSeries(56, 94, null),
    },
    hostingProvider:"vercel",
    dominant5xx:null,
    routes: [{ path: "/", requests: 320, cached: 100, "2xx": 315, "3xx": 4, "4xx": 1, "5xx": 0 },{ path: "/work/[id]", requests: 180, cached: 98, "2xx": 178, "3xx": 2, "4xx": 0, "5xx": 0 },{ path: "/assets/fonts", requests: 90, cached: 100, "2xx": 90, "3xx": 0, "4xx": 0, "5xx": 0 },{ path: "/contact", requests: 45, cached: 60, "2xx": 42, "3xx": 2, "4xx": 1, "5xx": 0 }],
    deployments: []
  },
};

function getTotals(data) {
  return data.reduce((acc, d) => ({ "2xx": acc["2xx"]+d["2xx"], "3xx": acc["3xx"]+d["3xx"], "4xx": acc["4xx"]+d["4xx"], "5xx": acc["5xx"]+d["5xx"] }), { "2xx":0,"3xx":0,"4xx":0,"5xx":0 });
}

// ─── Color palette matching Donezo aesthetic ───
const G = {
  green:     "#1a6b3c",   // deep forest green (sidebar active, primary btn)
  greenMid:  "#2d8a55",   // mid green
  greenLight:"#e8f5ee",   // very light green tint for backgrounds
  greenPill: "#d1ead9",
  white:     "#ffffff",
  bg:        "#f4f6f8",   // page background
  card:      "#ffffff",
  border:    "#e8ecf0",
  text:      "#1a1f2e",
  muted:     "#7a8496",
  teal:      "#0891b2",
  amber:     "#d97706",
  red:       "#dc2626",
  blue:      "#2563eb",
};

const CODE_COLORS = { "2xx": G.greenMid, "3xx": G.teal, "4xx": G.amber, "5xx": G.red };
const CODE_BG     = { "2xx": "#e8f5ee", "3xx": "#e0f4f9", "4xx": "#fef3c7", "5xx": "#fee2e2" };

function Card({ children, style = {}, onClick }) {
  return (
    <div onClick={onClick} style={{
      background: G.card, borderRadius: 16, border: `1px solid ${G.border}`,
      boxShadow: "0 1px 4px rgba(0,0,0,0.06)", ...style,
      cursor: onClick ? "pointer" : "default",
    }}>
      {children}
    </div>
  );
}

function LiveIndicator({ timeSinceUpdate }) {
  return (
    <div style={{
      display:"flex", alignItems:"center", gap:6,
      fontSize:10, color:G.muted, fontWeight:500,
    }}>
      <div style={{display:"flex",alignItems:"center",gap:4}}>
        <div style={{width:6,height:6,borderRadius:"50%",background:G.greenMid}}/>
        <span style={{color:G.greenMid,fontWeight:600}}>Live</span>
      </div>
      <span>updated {timeSinceUpdate}s ago</span>
    </div>
  );
}

function MiniSparkline({ series }) {
  const vals = series.map(d => d["2xx"]+d["3xx"]+d["4xx"]+d["5xx"]);
  const max = Math.max(...vals, 1);
  const w = 72, h = 24;
  const pts = vals.map((v,i) => `${(i/(vals.length-1))*w},${h-(v/max)*h}`).join(" ");
  return (
    <svg width={w} height={h} style={{ display:"block" }}>
      <polyline points={pts} fill="none" stroke={G.greenMid} strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

// Error-only chart — 4XX and 5XX, spikes prominent, deploy marker bold
function ErrorChart({ series, deployments=[], height=160, specificCodes=null, timeSinceUpdate }) {
  const [hovered, setHovered] = useState(null);
  const errSeries = series.map(d => ({ ...d, total: d["4xx"]+d["5xx"] }));
  const max = Math.max(...errSeries.map(d => d.total), 1);
  const w = 100 / series.length;

  // Find the spike — the highest error bar
  const maxIdx = errSeries.reduce((best,d,i) => d.total > errSeries[best].total ? i : best, 0);
  const hasSpike = errSeries[maxIdx].total > 0;

  const aggregated5xx = useMemo(() => {
    if (!specificCodes) return [];
    const counts = {};
    specificCodes.forEach(route => {
      (route["5xx_codes"] || []).forEach(c => {
        const key = `${c.code} ${c.label}`;
        counts[key] = (counts[key] || 0) + c.count;
      });
    });
    return Object.entries(counts).sort((a,b) => b[1]-a[1]);
  }, [specificCodes]);

  return (
    <div style={{ position:"relative", width:"100%", height: height+8 }}>
      {/* Live indicator */}
      {timeSinceUpdate !== undefined && (
        <div style={{position:"absolute",top:-6,right:0,zIndex:5}}>
          <LiveIndicator timeSinceUpdate={timeSinceUpdate} />
        </div>
      )}
      <svg width="100%" height={height} style={{ display:"block" }}>
        {/* Grid lines */}
        {[0.25,0.5,0.75,1].map(f => (
          <line key={f} x1="0" y1={height-f*height} x2="100%" y2={height-f*height} stroke={G.border} strokeWidth="1"/>
        ))}

        {errSeries.map((d,i) => {
          const ox = `${i*w+w*0.2}%`, bw = `${w*0.6}%`;
          const s5 = (d["5xx"]/max)*height;
          const s4 = (d["4xx"]/max)*height;
          const isSpike = i===maxIdx && hasSpike;
          const deployHere = deployments.find(dep=>dep.point===i);

          let y = height;
          const segs = [];
          if(d["5xx"]>0){y-=s5; segs.push({y,h:s5,fill:G.red});}
          if(d["4xx"]>0){y-=s4; segs.push({y,h:s4,fill:G.amber});}

          return (
            <g key={i}
              onMouseEnter={()=>setHovered({...d,i,x:i*w,isDeploy:!!deployHere,deployLabel:deployHere?.label,isSpike})}
              onMouseLeave={()=>setHovered(null)}
              style={{cursor: d.total>0 ? "crosshair" : "default"}}
            >
              {/* Spike glow background */}
              {isSpike && (
                <rect x={`${i*w}%`} y={0} width={`${w}%`} height={height}
                  fill={G.red} opacity="0.06" rx="4"/>
              )}
              {segs.map((seg,si)=>(
                <rect key={si} x={ox} y={seg.y} width={bw} height={seg.h} fill={seg.fill} rx="3"
                  opacity={hovered?.i===i ? 1 : isSpike ? 1 : 0.85}/>
              ))}
              {/* Bold deploy marker */}
              {deployHere && (
                <line x1={`${i*w+w*0.5}%`} y1={0} x2={`${i*w+w*0.5}%`} y2={height}
                  stroke={G.green} strokeWidth="2" strokeDasharray="5,3" opacity="0.9"/>
              )}
            </g>
          );
        })}

        {/* Spike annotation arrow */}
        {hasSpike && (
          <text
            x={`${maxIdx*w+w*0.5}%`}
            y={height - (errSeries[maxIdx].total/max)*height - 8}
            textAnchor="middle" fontSize="12" fill={G.red} fontWeight="700"
          >▲</text>
        )}
      </svg>

      {/* Deploy label pill — bold and clearly visible */}
      {deployments.map((dep,i) => (
        <div key={i} style={{
          position:"absolute", top:-26, left:`${dep.point*w+w*0.5}%`,
          transform:"translateX(-50%)",
          background:G.green, color:G.white,
          fontSize:10, fontWeight:700, padding:"3px 10px", borderRadius:99,
          whiteSpace:"nowrap", pointerEvents:"none",
          boxShadow:`0 2px 6px ${G.green}55`,
        }}>
          🚀 {dep.label}
        </div>
      ))}

      {/* Spike label below chart */}
      {hasSpike && errSeries[maxIdx].total > 0 && (
        <div style={{
          position:"absolute",
          left:`${maxIdx*w+w*0.5}%`, bottom:-20,
          transform:"translateX(-50%)",
          fontSize:9, fontWeight:700, color:G.red,
          whiteSpace:"nowrap", pointerEvents:"none",
        }}>
          peak
        </div>
      )}

      {/* Zero-error state */}
      {!hasSpike && (
        <div style={{
          position:"absolute", inset:0, display:"flex", alignItems:"center", justifyContent:"center",
          flexDirection:"column", gap:6, pointerEvents:"none",
        }}>
          <div style={{fontSize:22}}>✓</div>
          <div style={{fontSize:13,fontWeight:600,color:G.greenMid}}>No errors in this period</div>
        </div>
      )}

      {/* Hover tooltip */}
      {hovered && hovered.total > 0 && (
        <div style={{
          position:"absolute", top:0, left:`${Math.min(hovered.x,62)}%`,
          background:G.white, border:`1px solid ${G.border}`, borderRadius:10,
          padding:"10px 14px", pointerEvents:"none", zIndex:10, minWidth:170,
          boxShadow:"0 4px 16px rgba(0,0,0,0.10)", fontFamily:"'DM Sans',sans-serif", fontSize:12,
        }}>
          {hovered.isDeploy && (
            <div style={{fontSize:10,fontWeight:700,color:G.green,marginBottom:6,background:G.greenLight,borderRadius:6,padding:"3px 8px"}}>
              🚀 Deploy: {hovered.deployLabel}
            </div>
          )}
          {hovered.isSpike && (
            <div style={{fontSize:10,fontWeight:700,color:G.red,marginBottom:6,background:"#fee2e2",borderRadius:6,padding:"3px 8px"}}>
              ▲ Peak error spike
            </div>
          )}
          <div style={{fontWeight:700,color:G.text,marginBottom:6}}>Errors: {hovered.total}</div>
          {hovered["4xx"]>0 && (
            <div style={{color:G.amber,fontWeight:600,display:"flex",justifyContent:"space-between",marginBottom:3}}>
              <span>4XX Client</span><span>{hovered["4xx"]}</span>
            </div>
          )}
          {hovered["5xx"]>0 && (
            <div style={{marginBottom:3}}>
              <div style={{color:G.red,fontWeight:600,display:"flex",justifyContent:"space-between"}}>
                <span>5XX Server</span><span>{hovered["5xx"]}</span>
              </div>
              {aggregated5xx.length>0 && (
                <div style={{marginTop:4,paddingLeft:4,borderLeft:`2px solid #fecaca`}}>
                  {aggregated5xx.map(([label,count],ci)=>(
                    <div key={ci} style={{fontSize:10,color:G.muted,display:"flex",justifyContent:"space-between",gap:8,marginBottom:2}}>
                      <span>↳ {label}</span><span>×{count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CacheRateChart({ series, deployments=[], height=140, timeSinceUpdate }) {
  const [hovered, setHovered] = useState(null);
  const max = 100;
  const min = 0;
  const threshold = 80;
  const w = 100 / series.length;

  // Detect cache drops and recovery points near deployments
  const annotations = useMemo(() => {
    const result = [];
    deployments.forEach(dep => {
      const deployIdx = dep.point;

      // Look for drops within 3 data points after deploy
      let dropPoint = null;
      let maxDrop = 0;
      for (let i = deployIdx; i <= Math.min(deployIdx + 3, series.length - 1); i++) {
        if (i > 0) {
          const drop = series[deployIdx] - series[i];
          if (drop > maxDrop) {
            maxDrop = drop;
            dropPoint = i;
          }
        }
      }

      // If drop is more than 15pp, add drop annotation
      if (maxDrop > 15 && dropPoint !== null) {
        result.push({
          type: 'drop',
          point: dropPoint,
          value: series[dropPoint],
          label: '⚠ Cache dropped after deploy'
        });

        // Look for recovery point (when it goes back above 80%)
        for (let i = dropPoint + 1; i < series.length; i++) {
          if (series[i] >= threshold) {
            result.push({
              type: 'recovery',
              point: i,
              value: series[i],
              label: '✓ Cache recovered'
            });
            break; // Only mark first recovery
          }
        }
      }
    });
    return result;
  }, [series, deployments, threshold]);

  return (
    <div style={{ position:"relative", width:"100%", height: height+8 }}>
      {/* Live indicator */}
      {timeSinceUpdate !== undefined && (
        <div style={{position:"absolute",top:-6,right:0,zIndex:5}}>
          <LiveIndicator timeSinceUpdate={timeSinceUpdate} />
        </div>
      )}
      <svg width="100%" height={height} style={{ display:"block" }}>
        {/* Grid lines */}
        {[0.25,0.5,0.75,1].map(f => (
          <line key={f} x1="0" y1={height-f*height} x2="100%" y2={height-f*height} stroke={G.border} strokeWidth="1"/>
        ))}

        {/* Threshold line at 80% */}
        <line
          x1="0"
          y1={height - (threshold/max)*height}
          x2="100%"
          y2={height - (threshold/max)*height}
          stroke={G.red}
          strokeWidth="1.5"
          strokeDasharray="4,4"
          opacity="0.6"
        />
        <text
          x="4"
          y={height - (threshold/max)*height - 4}
          fontSize="10"
          fill={G.red}
          fontWeight="600"
        >threshold (80%)</text>

        {/* Cache rate line */}
        <polyline
          points={series.map((val,i) => `${(i/(series.length-1))*100}%,${height - (val/max)*height}`).join(" ")}
          fill="none"
          stroke={G.greenMid}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />

        {/* Data points */}
        {series.map((val,i) => {
          const deployHere = deployments.find(dep=>dep.point===i);
          const annotationHere = annotations.find(ann=>ann.point===i);
          return (
            <g key={i}>
              <circle
                cx={`${(i/(series.length-1))*100}%`}
                cy={height - (val/max)*height}
                r={hovered===i ? 5 : annotationHere ? 4 : 3}
                fill={val >= threshold ? G.greenMid : G.red}
                stroke={G.white}
                strokeWidth="1.5"
                style={{cursor:"crosshair"}}
                onMouseEnter={()=>setHovered(i)}
                onMouseLeave={()=>setHovered(null)}
              />
              {/* Deploy marker */}
              {deployHere && (
                <line
                  x1={`${(i/(series.length-1))*100}%`}
                  y1={0}
                  x2={`${(i/(series.length-1))*100}%`}
                  y2={height}
                  stroke={G.green}
                  strokeWidth="2"
                  strokeDasharray="5,3"
                  opacity="0.9"
                />
              )}
            </g>
          );
        })}
      </svg>

      {/* Deploy label pills */}
      {deployments.map((dep,i) => (
        <div key={i} style={{
          position:"absolute", top:-26, left:`${(dep.point/(series.length-1))*100}%`,
          transform:"translateX(-50%)",
          background:G.green, color:G.white,
          fontSize:10, fontWeight:700, padding:"3px 10px", borderRadius:99,
          whiteSpace:"nowrap", pointerEvents:"none",
          boxShadow:`0 2px 6px ${G.green}55`,
        }}>
          🚀 {dep.label}
        </div>
      ))}

      {/* Annotation labels */}
      {annotations.map((ann, i) => (
        <div key={`ann-${i}`} style={{
          position:"absolute",
          top: height - (ann.value/max)*height + (ann.type === 'drop' ? 20 : -28),
          left:`${(ann.point/(series.length-1))*100}%`,
          transform:"translateX(-50%)",
          background: ann.type === 'drop' ? '#fee2e2' : G.greenLight,
          color: ann.type === 'drop' ? G.red : G.green,
          border: `1px solid ${ann.type === 'drop' ? '#fecaca' : G.greenMid}`,
          fontSize:10, fontWeight:700, padding:"4px 10px", borderRadius:8,
          whiteSpace:"nowrap", pointerEvents:"none",
          boxShadow:`0 2px 6px ${ann.type === 'drop' ? '#fca5a520' : `${G.green}20`}`,
        }}>
          {ann.label}
        </div>
      ))}

      {/* Hover tooltip */}
      {hovered !== null && (
        <div style={{
          position:"absolute",
          top:height - (series[hovered]/max)*height - 40,
          left:`${Math.min((hovered/(series.length-1))*100, 85)}%`,
          background:G.white, border:`1px solid ${G.border}`, borderRadius:10,
          padding:"8px 12px", pointerEvents:"none", zIndex:10,
          boxShadow:"0 4px 16px rgba(0,0,0,0.10)", fontFamily:"'DM Sans',sans-serif", fontSize:12,
        }}>
          <div style={{fontWeight:700,color:series[hovered] >= threshold ? G.greenMid : G.red}}>
            {series[hovered]}% cache hit
          </div>
        </div>
      )}
    </div>
  );
}

function CacheBar({ pct }) {
  const color = pct>=90 ? G.greenMid : pct>=70 ? G.amber : G.red;
  return (
    <div style={{display:"flex",alignItems:"center",gap:8}}>
      <div style={{flex:1, height:6, background:G.bg, borderRadius:99}}>
        <div style={{width:`${pct}%`,height:"100%",background:color,borderRadius:99,transition:"width 0.4s"}} />
      </div>
      <span style={{fontSize:11,fontWeight:600,color,minWidth:32}}>{pct}%</span>
    </div>
  );
}

function StatusPill({ has5xx }) {
  return (
    <span style={{
      display:"inline-flex", alignItems:"center", gap:4, fontSize:11, fontWeight:600,
      padding:"3px 10px", borderRadius:99,
      background: has5xx ? "#fee2e2" : G.greenPill,
      color: has5xx ? G.red : G.green,
    }}>
      <span style={{width:6,height:6,borderRadius:"50%",background:has5xx?G.red:G.greenMid,display:"inline-block"}} />
      {has5xx ? "Errors" : "Healthy"}
    </span>
  );
}

function CodeBadge({ code, count, label, group }) {
  return (
    <div style={{
      display:"flex", alignItems:"center", gap:10,
      padding:"6px 12px", background:CODE_BG[group],
      border:`1px solid ${CODE_COLORS[group]}30`, borderRadius:8,
    }}>
      <span style={{fontSize:12,fontWeight:700,color:CODE_COLORS[group],minWidth:30}}>{code}</span>
      <span style={{fontSize:12,color:G.text,flex:1}}>{label}</span>
      <span style={{fontSize:11,color:G.muted,fontWeight:500}}>×{count}</span>
    </div>
  );
}

function RouteRow({ route, specificCodes, isLast }) {
  const [expanded, setExpanded] = useState(false);
  const has5xx = route["5xx"]>0;
  const has4xx = route["4xx"]>0;
  return (
    <div style={{borderBottom: isLast ? "none" : `1px solid ${G.border}`}}>
      <div onClick={()=>setExpanded(e=>!e)}
        style={{
          display:"grid", gridTemplateColumns:"22px 1fr 80px 110px 56px 56px 56px 56px",
          padding:"11px 16px", cursor:"pointer", alignItems:"center",
          background: expanded ? G.greenLight : "transparent",
          transition:"background 0.15s", borderRadius: expanded ? "0" : "0",
          minWidth:"700px",
        }}
        onMouseEnter={e=>e.currentTarget.style.background=G.greenLight}
        onMouseLeave={e=>e.currentTarget.style.background=expanded?G.greenLight:"transparent"}
      >
        <span style={{fontSize:9,color:G.muted,transition:"transform 0.15s",display:"inline-block",transform:expanded?"rotate(90deg)":"rotate(0deg)"}}>▶</span>
        <span style={{fontSize:12,fontWeight:500,color:G.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",paddingRight:12,fontFamily:"'DM Mono', monospace"}}>{route.path}</span>
        <span style={{fontSize:12,color:G.text,fontWeight:500}}>{route.requests.toLocaleString()}</span>
        <div style={{paddingRight:12}}><CacheBar pct={route.cached}/></div>
        <span style={{fontSize:12,fontWeight:600,color:route["2xx"]>0?G.greenMid:G.muted}}>{route["2xx"]}</span>
        <span style={{fontSize:12,fontWeight:600,color:route["3xx"]>0?G.teal:G.muted}}>{route["3xx"]}</span>
        <span style={{fontSize:12,fontWeight:600,color:has4xx?G.amber:G.muted}}>{route["4xx"]}</span>
        <span style={{fontSize:12,fontWeight:700,color:has5xx?G.red:G.muted}}>{route["5xx"]}</span>
      </div>
      {expanded && specificCodes && (
        <div style={{background:G.bg, padding:"14px 20px 16px 42px", borderTop:`1px solid ${G.border}`,minWidth:"700px"}}>
          {/* Cache Section */}
          {route.cached < 80 && (
            <div style={{marginBottom:16}}>
              <div style={{fontSize:11,fontWeight:600,color:G.muted,letterSpacing:"0.05em",textTransform:"uppercase",marginBottom:12}}>Cache Performance</div>
              {route.cached === 0 ? (
                <div style={{
                  padding:"12px 16px",
                  background:"#fee2e2",
                  border:`1px solid ${G.red}`,
                  borderRadius:10,
                  display:"flex",
                  alignItems:"flex-start",
                  gap:10,
                }}>
                  <span style={{fontSize:16,flexShrink:0}}>🚫</span>
                  <div>
                    <div style={{fontSize:12,fontWeight:700,color:G.red,marginBottom:4}}>This route is not being cached at all</div>
                    <div style={{fontSize:11,color:G.muted,lineHeight:1.5}}>
                      Likely intentional for dynamic routes like auth or checkout, but verify if unexpected.
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{
                  padding:"12px 16px",
                  background:"#fffbeb",
                  border:`1px solid ${G.amber}`,
                  borderRadius:10,
                  display:"flex",
                  alignItems:"flex-start",
                  gap:10,
                }}>
                  <span style={{fontSize:16,flexShrink:0}}>⚠️</span>
                  <div>
                    <div style={{fontSize:12,fontWeight:700,color:G.amber,marginBottom:4}}>Cache rate is low for this route ({route.cached}%)</div>
                    <div style={{fontSize:11,color:G.muted,lineHeight:1.5}}>
                      This may indicate a missing or misconfigured Cache-Control header in your code or deployment config. Check your <span style={{fontFamily:"'DM Mono',monospace",fontSize:10}}>vercel.json</span>, <span style={{fontFamily:"'DM Mono',monospace",fontSize:10}}>next.config.js</span>, or response headers in browser DevTools.
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* HTTP Codes Section */}
          <div style={{fontSize:11,fontWeight:600,color:G.muted,letterSpacing:"0.05em",textTransform:"uppercase",marginBottom:12}}>Specific HTTP Codes</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(220px,1fr))",gap:12}}>
            {[["2xx_codes","2xx"],["3xx_codes","3xx"],["4xx_codes","4xx"],["5xx_codes","5xx"]].map(([key,group])=>{
              const codes = specificCodes[key];
              if(!codes||codes.length===0) return null;
              return (
                <div key={group}>
                  <div style={{fontSize:11,fontWeight:700,color:CODE_COLORS[group],marginBottom:6,textTransform:"uppercase"}}>{group}</div>
                  <div style={{display:"flex",flexDirection:"column",gap:4}}>
                    {codes.map((c,ci)=><CodeBadge key={ci} code={c.code} count={c.count} label={c.label} group={group}/>)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [selectedProject, setSelectedProject] = useState(null);
  const [timeRange, setTimeRange] = useState("1h");
  const [activeTab, setActiveTab] = useState("metrics");
  const [lastUpdate, setLastUpdate] = useState(Date.now());
  const [timeSinceUpdate, setTimeSinceUpdate] = useState(0);
  const [cacheFlash, setCacheFlash] = useState(null); // 'green', 'red', or null
  const prevCacheHitRef = useRef(null);

  const proj = selectedProject;
  const data = proj ? PROJECT_DATA[proj.id][timeRange] : null;
  const totals = data ? getTotals(data) : null;
  const total = totals ? totals["2xx"]+totals["3xx"]+totals["4xx"]+totals["5xx"] : 0;
  const routes = proj ? PROJECT_DATA[proj.id].routes : null;
  const specificCodes = proj ? ROUTE_SPECIFIC_CODES[proj.id] : null;
  const cacheHit = proj ? PROJECT_DATA[proj.id].cacheHit : null;
  const deployments = proj ? PROJECT_DATA[proj.id].deployments : [];
  const hostingProvider = proj ? PROJECT_DATA[proj.id].hostingProvider : null;

  // Auto-refresh data every 30 seconds on Metrics tab
  useEffect(() => {
    if (!proj || activeTab !== "metrics") return;

    const refreshInterval = setInterval(() => {
      // Regenerate data for current project
      const pointsMap = { "1h": 30, "12h": 48, "24h": 48, "7d": 56 };
      const points = pointsMap[timeRange];

      // Get current config for this project
      const configs = {
        1: { base2xx: 18, base3xx: 4, base4xx: 1, base5xx: 0.3, spike: 15, cacheRate: 97, deployPoint: 22 },
        2: { base2xx: 8, base3xx: 6, base4xx: 3, base5xx: 0.5, spike: 12, cacheRate: 61, deployPoint: 18 },
        3: { base2xx: 35, base3xx: 8, base4xx: 2, base5xx: 0, spike: null, cacheRate: 99, deployPoint: null },
        4: { base2xx: 6, base3xx: 2, base4xx: 1, base5xx: 0, spike: null, cacheRate: 94, deployPoint: null },
      };
      const config = configs[proj.id];

      // Regenerate time series
      PROJECT_DATA[proj.id][timeRange] = generateTimeSeries(
        points, config.base2xx, config.base3xx, config.base4xx, config.base5xx, config.spike
      );

      // Regenerate cache rate series
      PROJECT_DATA[proj.id].cacheRateTimeSeries[timeRange] = generateCacheRateSeries(
        points, config.cacheRate, config.deployPoint
      );

      // Slightly vary cache hit percentage (±1-2%)
      const oldCacheHit = PROJECT_DATA[proj.id].cacheHit;
      const variation = (Math.random() - 0.5) * 3; // -1.5 to +1.5
      const newCacheHit = Math.max(0, Math.min(100, Math.round(oldCacheHit + variation)));
      PROJECT_DATA[proj.id].cacheHit = newCacheHit;

      // Detect change and flash border
      if (prevCacheHitRef.current !== null && newCacheHit !== oldCacheHit) {
        if (newCacheHit > prevCacheHitRef.current) {
          setCacheFlash('green');
        } else if (newCacheHit < prevCacheHitRef.current) {
          setCacheFlash('red');
        }
        setTimeout(() => setCacheFlash(null), 800);
      }
      prevCacheHitRef.current = newCacheHit;

      setLastUpdate(Date.now());
    }, 30000); // 30 seconds

    return () => clearInterval(refreshInterval);
  }, [proj, activeTab, timeRange]);

  // Update time since last update every second
  useEffect(() => {
    if (!proj || activeTab !== "metrics") return;

    const timer = setInterval(() => {
      setTimeSinceUpdate(Math.floor((Date.now() - lastUpdate) / 1000));
    }, 1000);

    return () => clearInterval(timer);
  }, [proj, activeTab, lastUpdate]);

  // Initialize prev cache hit on project change
  useEffect(() => {
    if (proj && cacheHit !== null) {
      prevCacheHitRef.current = cacheHit;
    }
  }, [proj?.id]);

  const projectSummaries = useMemo(()=>PROJECTS.map(p=>{
    const d=PROJECT_DATA[p.id]["1h"]; const t=getTotals(d);
    return {...p,totals:t,total:t["2xx"]+t["3xx"]+t["4xx"]+t["5xx"],cacheHit:PROJECT_DATA[p.id].cacheHit};
  }),[]);

  const goBack = () => { setSelectedProject(null); setActiveTab("metrics"); };

  return (
    <div style={{display:"flex",width:"100%",minHeight:"100vh",overflow:"hidden",background:G.bg,fontFamily:"'DM Sans',sans-serif",color:G.text}}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet"/>
      <style>{`
        * { box-sizing:border-box; margin:0; padding:0; }
        html, body { margin: 0; padding: 0; width: 100%; overflow-x: hidden; }
        button { font-family: 'DM Sans', sans-serif; }
        @keyframes pulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.05); }
        }
      `}</style>

      {/* Sidebar */}
      <div style={{
        width:220, minWidth:220, flexShrink:0, height:"100vh", position:"fixed", top:0, left:0,
        overflowY:"auto", background:G.white, borderRight:`1px solid ${G.border}`,
        display:"flex", flexDirection:"column", zIndex:20,
        boxShadow:"2px 0 8px rgba(0,0,0,0.04)",
      }}>
        {/* Logo */}
        <div style={{padding:"22px 20px 18px", borderBottom:`1px solid ${G.border}`}}>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <div style={{
              width:34, height:34, borderRadius:10, background:G.green,
              display:"flex",alignItems:"center",justifyContent:"center",
            }}>
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                <circle cx="5" cy="5" r="2.5" fill="white" opacity="0.9"/>
                <circle cx="13" cy="5" r="2.5" fill="white" opacity="0.6"/>
                <circle cx="5" cy="13" r="2.5" fill="white" opacity="0.6"/>
                <circle cx="13" cy="13" r="2.5" fill="white" opacity="0.9"/>
              </svg>
            </div>
            <div>
              <div style={{fontSize:15,fontWeight:700,color:G.text}}>EdgeWatch</div>
              <div style={{fontSize:10,color:G.muted}}>Agency Monitor</div>
            </div>
          </div>
        </div>

        {/* Nav label */}
        <div style={{padding:"20px 20px 8px"}}>
          <div style={{fontSize:10,fontWeight:600,color:G.muted,letterSpacing:"0.08em",textTransform:"uppercase"}}>Menu</div>
        </div>

        {/* Project list */}
        <div style={{flex:1,overflowY:"auto",padding:"0 10px"}}>
          {projectSummaries.map(p => {
            const has5xx = p.totals["5xx"]>0;
            const active = proj?.id===p.id;
            return (
              <div key={p.id} onClick={()=>{setSelectedProject(p);setActiveTab("metrics");}}
                style={{
                  padding:"9px 12px", cursor:"pointer", borderRadius:10, marginBottom:2,
                  background: active ? G.greenLight : "transparent",
                  borderLeft: active ? `3px solid ${G.green}` : "3px solid transparent",
                  transition:"all 0.15s",
                }}>
                <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                  <span style={{fontSize:12.5,fontWeight:active?600:400,color:active?G.green:G.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",maxWidth:110}}>{p.name}</span>
                  {has5xx && <span style={{fontSize:9,fontWeight:700,color:G.red,background:"#fee2e2",borderRadius:99,padding:"1px 7px"}}>ERR</span>}
                </div>
                <div style={{fontSize:10,color:G.muted,marginTop:1}}>{p.framework}</div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div style={{padding:"14px 20px",borderTop:`1px solid ${G.border}`}}>
          <div style={{fontSize:11,color:G.muted}}>
            <span style={{color:projectSummaries.filter(p=>p.totals["5xx"]>0).length>0?G.red:G.greenMid,fontWeight:600}}>
              {projectSummaries.filter(p=>p.totals["5xx"]>0).length}
            </span> project(s) with errors
          </div>
        </div>
      </div>

      {/* Main */}
      <div style={{marginLeft:220,flex:1,width:"calc(100% - 220px)",minHeight:"100vh",display:"flex",flexDirection:"column"}}>
        {/* Topbar */}
        <div style={{
          height:58, background:G.white, borderBottom:`1px solid ${G.border}`,
          display:"flex",alignItems:"center",padding:"0 40px",gap:12,
          position:"sticky",top:0,zIndex:10,
          boxShadow:"0 1px 4px rgba(0,0,0,0.04)",
          width:"100%",
          boxSizing:"border-box",
        }}>
          {proj && (
            <button onClick={goBack} style={{
              display:"flex",alignItems:"center",gap:6,
              fontSize:12,fontWeight:500,color:G.muted,
              background:G.bg, border:`1px solid ${G.border}`,
              borderRadius:99, padding:"5px 14px", cursor:"pointer",
              transition:"all 0.15s", flexShrink:0,
            }}
              onMouseEnter={e=>{e.currentTarget.style.background=G.greenLight;e.currentTarget.style.color=G.green;e.currentTarget.style.borderColor=G.greenMid;}}
              onMouseLeave={e=>{e.currentTarget.style.background=G.bg;e.currentTarget.style.color=G.muted;e.currentTarget.style.borderColor=G.border;}}
            >
              ← All Projects
            </button>
          )}

          <div style={{flex:1}}>
            <div style={{fontSize:16,fontWeight:700,color:G.text}}>{proj ? proj.name : "Dashboard"}</div>
            <div style={{fontSize:11,color:G.muted}}>{proj ? `${proj.framework} · ${proj.env}` : "Plan, prioritize, and monitor your edge requests."}</div>
          </div>

          {proj && (
            <>
              {/* Time range */}
              <div style={{display:"flex",background:G.bg,borderRadius:10,border:`1px solid ${G.border}`,overflow:"hidden",padding:3,gap:2}}>
                {["1h","12h","24h","7d"].map(t=>(
                  <button key={t} onClick={()=>setTimeRange(t)} style={{
                    padding:"4px 12px", fontSize:12, fontWeight:timeRange===t?600:400,
                    background:timeRange===t?G.white:"transparent",
                    color:timeRange===t?G.text:G.muted,
                    border:"none", borderRadius:7, cursor:"pointer", transition:"all 0.15s",
                    boxShadow:timeRange===t?"0 1px 4px rgba(0,0,0,0.08)":"none",
                  }}>{t}</button>
                ))}
              </div>
              {/* Tabs */}
              <div style={{display:"flex",gap:2}}>
                {["metrics","routes","correlation"].map(tab=>(
                  <button key={tab} onClick={()=>setActiveTab(tab)} style={{
                    padding:"6px 14px", fontSize:12, fontWeight:activeTab===tab?600:400,
                    background:activeTab===tab?G.green:"transparent",
                    color:activeTab===tab?G.white:G.muted,
                    border:"none", borderRadius:99, cursor:"pointer", transition:"all 0.15s",
                    textTransform:"capitalize",
                  }}>{tab}</button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Content */}
        <div style={{padding:"32px 40px",flex:1,width:"100%",boxSizing:"border-box"}}>
          {!proj ? (
            /* Overview grid */
            <div style={{width:"100%"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:24,flexWrap:"wrap",gap:16,width:"100%"}}>
                <div>
                  <div style={{fontSize:22,fontWeight:700}}>All Projects</div>
                  <div style={{fontSize:13,color:G.muted,marginTop:2}}>Last 1h overview across all client sites</div>
                </div>
                <button style={{
                  display:"flex",alignItems:"center",gap:8,
                  background:G.green, color:G.white, border:"none",
                  borderRadius:12, padding:"10px 20px", fontSize:13, fontWeight:600, cursor:"pointer",
                  boxShadow:`0 2px 8px ${G.green}44`,
                }}>
                  + Add Project
                </button>
              </div>

              <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(320px,1fr))",gap:16,width:"100%"}}>
                {projectSummaries.map(p=>{
                  const has5xx = p.totals["5xx"]>0;
                  return (
                    <Card key={p.id} onClick={()=>{setSelectedProject(p);setActiveTab("metrics");}}
                      style={{padding:20, transition:"box-shadow 0.15s, transform 0.15s"}}
                      onMouseEnter={e=>{e.currentTarget.style.boxShadow="0 4px 16px rgba(0,0,0,0.10)"; e.currentTarget.style.transform="translateY(-1px)";}}
                      onMouseLeave={e=>{e.currentTarget.style.boxShadow="0 1px 4px rgba(0,0,0,0.06)"; e.currentTarget.style.transform="translateY(0)";}}
                    >
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:14}}>
                        <div>
                          <div style={{fontSize:14,fontWeight:700,color:G.text}}>{p.name}</div>
                          <div style={{fontSize:11,color:G.muted,marginTop:2}}>{p.framework} · {p.env}</div>
                        </div>
                        <StatusPill has5xx={has5xx}/>
                      </div>

                      <div style={{marginBottom:14}}>
                        <MiniSparkline series={PROJECT_DATA[p.id]["1h"]}/>
                      </div>

                      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:8,marginBottom:14}}>
                        {[["2xx",G.greenMid],["3xx",G.teal],["4xx",G.amber],["5xx",G.red]].map(([k,c])=>(
                          <div key={k} style={{textAlign:"center",background:G.bg,borderRadius:8,padding:"8px 4px"}}>
                            <div style={{fontSize:18,fontWeight:700,color:p.totals[k]>0?c:G.muted}}>{p.totals[k]}</div>
                            <div style={{fontSize:10,color:G.muted,fontWeight:500}}>{k.toUpperCase()}</div>
                          </div>
                        ))}
                      </div>

                      <div>
                        <div style={{fontSize:11,color:G.muted,fontWeight:500,marginBottom:5}}>Cache Hit Rate</div>
                        <CacheBar pct={p.cacheHit}/>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Project detail */
            <div style={{width:"100%"}}>
              {activeTab==="metrics" && (
                <div style={{width:"100%"}}>
                  {/* Total Requests - Stacked Bar */}
                  <Card style={{padding:"24px",marginBottom:24,width:"100%"}}>
                    <div style={{marginBottom:16}}>
                      <div style={{fontSize:32,fontWeight:800,color:G.text}}>{total.toLocaleString()}</div>
                      <div style={{fontSize:13,color:G.muted,marginTop:4}}>Total Requests — last {timeRange}</div>
                    </div>

                    {/* Stacked horizontal bar */}
                    <div style={{width:"100%",height:60,background:G.bg,borderRadius:12,overflow:"hidden",display:"flex",position:"relative"}}>
                      {[
                        { k:"2xx", label:"2XX", color:G.greenMid },
                        { k:"3xx", label:"3XX", color:G.teal },
                        { k:"4xx", label:"4XX", color:G.amber },
                        { k:"5xx", label:"5XX", color:G.red },
                      ].map((item,idx)=>{
                        const val = totals[item.k];
                        const pct = total>0 ? (val/total)*100 : 0;
                        if(pct === 0) return null;
                        return (
                          <div key={item.k} style={{
                            width:`${pct}%`,
                            height:"100%",
                            background:item.color,
                            display:"flex",
                            alignItems:"center",
                            justifyContent:"center",
                            flexDirection:"column",
                            color:G.white,
                            borderRight: idx < 3 ? `1px solid ${G.white}50` : "none",
                          }}>
                            <div style={{fontSize:11,fontWeight:700,opacity:0.9}}>{item.label}</div>
                            <div style={{fontSize:16,fontWeight:800}}>{val.toLocaleString()}</div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Legend below bar */}
                    <div style={{display:"flex",gap:24,marginTop:16,flexWrap:"wrap"}}>
                      {[
                        { k:"2xx", label:"Success", color:G.greenMid },
                        { k:"3xx", label:"Redirects", color:G.teal },
                        { k:"4xx", label:"Client Errors", color:G.amber },
                        { k:"5xx", label:"Server Errors", color:G.red },
                      ].map(item=>{
                        const val = totals[item.k];
                        const pct = total>0 ? (val/total)*100 : 0;
                        return (
                          <div key={item.k} style={{display:"flex",alignItems:"center",gap:8}}>
                            <div style={{width:12,height:12,background:item.color,borderRadius:3}}/>
                            <div style={{fontSize:12,color:G.text}}>
                              <span style={{fontWeight:600}}>{item.label}</span>
                              <span style={{color:G.muted,marginLeft:6}}>{pct.toFixed(1)}%</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </Card>

                  {/* Error-only chart — 4XX and 5XX only, spikes now visible */}
                  <Card style={{padding:24,marginBottom:20,width:"100%"}}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
                      <div>
                        <div style={{fontSize:15,fontWeight:700}}>Error Chart</div>
                        <div style={{fontSize:12,color:G.muted,marginTop:2}}>4XX client errors and 5XX server errors only — last {timeRange}</div>
                      </div>
                      <div style={{display:"flex",gap:14,alignItems:"center"}}>
                        {[["4xx",G.amber,"Client Error"],["5xx",G.red,"Server Error"]].map(([k,c,l])=>(
                          <div key={k} style={{display:"flex",alignItems:"center",gap:5}}>
                            <div style={{width:10,height:10,background:c,borderRadius:3}}/>
                            <span style={{fontSize:11,color:G.muted,fontWeight:500}}>{k.toUpperCase()} {l}</span>
                          </div>
                        ))}
                        {deployments.length>0&&(
                          <div style={{display:"flex",alignItems:"center",gap:5}}>
                            <div style={{width:2,height:14,background:G.green,borderRadius:1}}/>
                            <span style={{fontSize:11,color:G.green,fontWeight:600}}>Deploy marker</span>
                          </div>
                        )}
                      </div>
                    </div>
                    <div style={{paddingTop: deployments.length>0 ? 28 : 0}}>
                      <ErrorChart series={data} deployments={deployments} height={160} specificCodes={specificCodes} timeSinceUpdate={timeSinceUpdate}/>
                    </div>
                  </Card>

                  {/* Cache */}
                  <Card style={{
                    padding:24,
                    width:"100%",
                    border: cacheFlash ? `2px solid ${cacheFlash === 'green' ? G.greenMid : G.red}` : `1px solid ${G.border}`,
                    transition: "border 0.3s ease-in-out",
                  }}>
                    <div style={{fontSize:15,fontWeight:700,marginBottom:14}}>Cache Hit Rate</div>
                    <div style={{marginBottom:16}}>
                      <div
                        key={cacheHit}
                        style={{
                          fontSize:48,
                          fontWeight:800,
                          color:cacheHit>=90?G.greenMid:cacheHit>=70?G.amber:G.red,
                          transition: "all 0.5s ease-in-out",
                          animation: cacheFlash ? "pulse 0.6s ease-in-out" : "none",
                        }}
                      >{cacheHit}%</div>
                      <div style={{fontSize:12,color:G.muted,marginTop:4}}>
                        {cacheHit>=90?"✓ Healthy — most requests served from edge cache"
                         :cacheHit>=70?"⚠ Moderate — some requests bypassing cache"
                         :"✗ Low — most requests hitting origin server"}
                      </div>
                    </div>
                    <div style={{paddingTop: deployments.length>0 ? 28 : 0}}>
                      <CacheRateChart series={PROJECT_DATA[proj.id].cacheRateTimeSeries[timeRange]} deployments={deployments} height={140} timeSinceUpdate={timeSinceUpdate}/>
                    </div>
                  </Card>
                </div>
              )}

              {activeTab==="routes" && (
                <div style={{width:"100%"}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16,width:"100%"}}>
                    <div>
                      <div style={{fontSize:16,fontWeight:700}}>Route Breakdown</div>
                      <div style={{fontSize:12,color:G.muted,marginTop:2}}>Click any row to expand specific HTTP codes</div>
                    </div>
                  </div>

                  {/* Cache Warnings */}
                  {(() => {
                    const lowCacheRoutes = routes.filter(r => r.cached > 0 && r.cached < 80);
                    return lowCacheRoutes.length > 0 ? (
                      <Card style={{padding:"16px 20px",marginBottom:16,width:"100%",background:"#fffbeb",border:`1px solid ${G.amber}`}}>
                        <div style={{fontSize:11,fontWeight:700,color:G.amber,marginBottom:12,textTransform:"uppercase",letterSpacing:"0.06em"}}>
                          ⚠ Cache Warnings — {lowCacheRoutes.length} route{lowCacheRoutes.length > 1 ? 's' : ''} below 80%
                        </div>
                        <div style={{display:"flex",flexDirection:"column",gap:10}}>
                          {lowCacheRoutes.map((r,i)=>(
                            <div key={i} style={{
                              display:"flex",alignItems:"center",gap:12,
                              background:G.white,borderRadius:8,padding:"10px 14px",
                              border:`1px solid ${G.border}`,
                            }}>
                              <div style={{flex:1,minWidth:0}}>
                                <div style={{fontSize:12,fontWeight:600,color:G.text,fontFamily:"'DM Mono',monospace",marginBottom:4,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
                                  {r.path}
                                </div>
                                <div style={{fontSize:11,color:G.muted,lineHeight:1.4}}>
                                  Low cache rate — may be pulling down overall performance
                                </div>
                              </div>
                              <div style={{width:140,flexShrink:0}}>
                                <CacheBar pct={r.cached}/>
                              </div>
                            </div>
                          ))}
                        </div>
                      </Card>
                    ) : (
                      <div style={{
                        padding:"12px 20px",marginBottom:16,width:"100%",
                        background:G.greenLight,border:`1px solid ${G.greenMid}`,borderRadius:10,
                        display:"flex",alignItems:"center",gap:10,
                      }}>
                        <div style={{width:6,height:6,borderRadius:"50%",background:G.greenMid}}/>
                        <div style={{fontSize:12,fontWeight:600,color:G.green}}>
                          All routes caching normally ✓
                        </div>
                      </div>
                    );
                  })()}

                  <Card style={{overflow:"auto",width:"100%"}}>
                    {/* Table header */}
                    <div style={{
                      display:"grid",gridTemplateColumns:"22px 1fr 80px 110px 56px 56px 56px 56px",
                      padding:"10px 16px",background:G.bg,borderBottom:`1px solid ${G.border}`,
                      minWidth:"700px",
                    }}>
                      <div/>
                      {["Path","Requests","Cached","2XX","3XX","4XX","5XX"].map(h=>(
                        <div key={h} style={{fontSize:10,fontWeight:700,color:G.muted,textTransform:"uppercase",letterSpacing:"0.06em"}}>{h}</div>
                      ))}
                    </div>
                    {routes.map((r,i)=>(
                      <RouteRow key={i} route={r} specificCodes={specificCodes?specificCodes[i]:null} isLast={i===routes.length-1}/>
                    ))}
                  </Card>

                  {routes.some(r=>r["5xx"]>0)&&(
                    <div style={{marginTop:16,background:"#fff5f5",border:`1px solid #fecaca`,borderRadius:12,padding:"16px 20px",width:"100%"}}>
                      <div style={{fontSize:11,fontWeight:700,color:G.red,marginBottom:8,textTransform:"uppercase",letterSpacing:"0.06em"}}>5XX Routes — Investigate</div>
                      {routes.filter(r=>r["5xx"]>0).map((r,i)=>(
                        <div key={i} style={{fontSize:12,color:G.text,marginBottom:4}}>
                          → <span style={{color:G.red,fontWeight:600}}>{r["5xx"]} errors</span> on <span style={{fontFamily:"'DM Mono',monospace"}}>{r.path}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab==="correlation" && (
                <div style={{width:"100%"}}>
                  <div style={{fontSize:16,fontWeight:700,marginBottom:20}}>Context & Correlation</div>
                  <div style={{display:"grid",gap:16,width:"100%"}}>

                    {/* Hosting Provider Status */}
                    {(() => {
                      const providerInfo = hostingProvider === "vercel"
                        ? { name:"Vercel", url:"https://www.vercel-status.com", icon:"▲" }
                        : { name:"Pantheon", url:"https://status.pantheon.io", icon:"⬡" };

                      // Aggregate 5xx codes from routes to determine if hosting-level errors exist
                      const all5xxCodes = specificCodes
                        ? specificCodes.flatMap(r => r["5xx_codes"] || [])
                        : [];
                      const hasHostingErrors = all5xxCodes.some(c => [502,503,504].includes(c.code));
                      const hasCodeErrors = all5xxCodes.some(c => [500,501].includes(c.code));

                      return (
                        <Card style={{padding:24,width:"100%"}}>
                          <div style={{fontSize:13,fontWeight:700,marginBottom:4}}>Hosting Provider Status</div>
                          <div style={{fontSize:12,color:G.muted,marginBottom:14}}>
                            If you're seeing 502 / 503 / 504 errors with no deployment nearby on the chart, check your provider's status page first — it may be an infrastructure outage, not your code.
                          </div>

                          {/* Single provider card */}
                          <div style={{
                            display:"flex", alignItems:"center", justifyContent:"space-between",
                            padding:"14px 16px", borderRadius:12,
                            background: G.greenLight, border:`1px solid ${G.greenMid}`,
                            marginBottom: (hasHostingErrors || hasCodeErrors) ? 12 : 0,
                          }}>
                            <div style={{display:"flex",alignItems:"center",gap:12}}>
                              <span style={{fontSize:20,color:G.green}}>{providerInfo.icon}</span>
                              <div>
                                <div style={{fontSize:14,fontWeight:700,color:G.green}}>{providerInfo.name}</div>
                                <div style={{fontSize:11,color:G.muted,marginTop:1}}>Your hosting provider for this project</div>
                              </div>
                            </div>
                            <a href={providerInfo.url} target="_blank" rel="noreferrer" style={{
                              fontSize:12, fontWeight:600, color:G.green,
                              background:G.white, border:`1px solid ${G.greenMid}`,
                              borderRadius:99, padding:"6px 16px",
                              textDecoration:"none",
                            }}>
                              Check Status ↗
                            </a>
                          </div>

                          {/* Smart diagnosis callout based on actual aggregated codes */}
                          {hasHostingErrors && (
                            <div style={{padding:"10px 14px",background:"#fff5f5",border:`1px solid #fecaca`,borderRadius:10,display:"flex",alignItems:"flex-start",gap:10}}>
                              <span style={{fontSize:15,marginTop:1}}>⚠️</span>
                              <div>
                                <div style={{fontSize:12,fontWeight:700,color:G.red,marginBottom:3}}>Hosting-level errors detected (502 / 503 / 504)</div>
                                <div style={{fontSize:11,color:G.muted,lineHeight:1.5}}>
                                  These errors mean the CDN couldn't reach your origin server. Check {providerInfo.name}'s status page before debugging your own code — this is likely an infrastructure outage.
                                </div>
                                <div style={{marginTop:6,display:"flex",flexWrap:"wrap",gap:4}}>
                                  {all5xxCodes.filter(c=>[502,503,504].includes(c.code)).map((c,i)=>(
                                    <span key={i} style={{fontSize:10,fontWeight:600,color:G.red,background:"#fee2e2",borderRadius:99,padding:"2px 8px"}}>{c.code} {c.label}</span>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}
                          {!hasHostingErrors && hasCodeErrors && (
                            <div style={{padding:"10px 14px",background:"#fefce8",border:`1px solid #fde68a`,borderRadius:10,display:"flex",alignItems:"flex-start",gap:10}}>
                              <span style={{fontSize:15,marginTop:1}}>🔍</span>
                              <div>
                                <div style={{fontSize:12,fontWeight:700,color:G.amber,marginBottom:3}}>Application-level errors detected (500 / 501)</div>
                                <div style={{fontSize:11,color:G.muted,lineHeight:1.5}}>
                                  These errors come from your own code or database, not the hosting infrastructure. Check the Routes tab to see which paths are affected.
                                </div>
                              </div>
                            </div>
                          )}
                        </Card>
                      );
                    })()}

                    {/* Deployments */}
                    <Card style={{padding:24,width:"100%"}}>
                      <div style={{fontSize:13,fontWeight:700,marginBottom:12}}>Deployments in Range</div>
                      {deployments.length===0?(
                        <div style={{fontSize:12,color:G.muted}}>No deployments in this time range.</div>
                      ):deployments.map((d,i)=>(
                        <div key={i} style={{display:"flex",alignItems:"center",gap:12,padding:"10px 0",borderBottom:`1px solid ${G.border}`}}>
                          <div style={{width:10,height:10,borderRadius:3,background:G.greenMid,flexShrink:0}}/>
                          <div style={{fontSize:13,fontWeight:600,color:G.text}}>{d.label}</div>
                          <div style={{fontSize:11,color:G.muted}}>Check chart for error correlation at the deploy marker</div>
                        </div>
                      ))}
                    </Card>

                    {/* Error origin */}
                    <Card style={{padding:24,width:"100%"}}>
                      <div style={{fontSize:13,fontWeight:700,marginBottom:14}}>Error Origin Analysis</div>
                      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(280px,1fr))",gap:12,width:"100%"}}>
                        {[
                          {label:"Edge / CDN",codes:"3XX · 4XX blocked",desc:"Short-circuited at the edge — never reached your server.",color:G.teal,bg:"#e0f4f9"},
                          {label:"Origin Server",codes:"4XX · 5XX",desc:"Request reached your server — check your code and database.",color:G.amber,bg:"#fef3c7"},
                          {label:"Hosting Infra",codes:"502 · 503 · 504",desc:"Infrastructure issue — check your hosting provider's status page.",color:G.red,bg:"#fee2e2"},
                        ].map((item,i)=>(
                          <div key={i} style={{background:item.bg,borderRadius:12,padding:16}}>
                            <div style={{fontSize:11,fontWeight:700,color:item.color,marginBottom:6,textTransform:"uppercase",letterSpacing:"0.06em"}}>{item.label}</div>
                            <div style={{fontSize:12,fontWeight:600,color:G.text,marginBottom:6,fontFamily:"'DM Mono',monospace"}}>{item.codes}</div>
                            <div style={{fontSize:12,color:G.muted,lineHeight:1.5}}>{item.desc}</div>
                          </div>
                        ))}
                      </div>
                    </Card>

                    {/* Chain */}
                    <Card style={{padding:24,width:"100%"}}>
                      <div style={{fontSize:13,fontWeight:700,marginBottom:14}}>Request Chain — Where Errors Originate</div>
                      <div style={{display:"flex",alignItems:"center",overflowX:"auto",gap:0}}>
                        {[
                          {name:"User",codes:["sends request"],colors:[G.muted]},
                          {name:"CDN / Edge",codes:["2XX cache hit","3XX redirect","4XX blocked","5XX unreachable"],colors:[G.greenMid,G.teal,G.amber,G.red]},
                          {name:"Origin Server",codes:["2XX success","4XX denied","5XX crash"],colors:[G.greenMid,G.amber,G.red]},
                          {name:"Database",codes:["→ causes 5XX"],colors:[G.red]},
                        ].map((node,i,arr)=>(
                          <div key={i} style={{display:"flex",alignItems:"center"}}>
                            <div style={{background:G.bg,border:`1px solid ${G.border}`,borderRadius:12,padding:"14px 16px",minWidth:130}}>
                              <div style={{fontSize:11,fontWeight:700,color:G.text,marginBottom:8}}>{node.name}</div>
                              {node.codes.map((c,ci)=>(
                                <div key={ci} style={{fontSize:10,color:node.colors[ci],fontWeight:500,marginBottom:3}}>{c}</div>
                              ))}
                            </div>
                            {i<arr.length-1&&<div style={{fontSize:16,color:G.border,padding:"0 8px",flexShrink:0}}>→</div>}
                          </div>
                        ))}
                      </div>
                    </Card>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
