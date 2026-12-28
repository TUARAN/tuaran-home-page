export const theme = `
:host{display:block;color:#203435;font:14px/1.6 system-ui,sans-serif;--green:#106357;--line:#dae3df}
*{box-sizing:border-box}
main{max-width:1160px;padding:clamp(12px,3vw,34px);margin:auto}
h1,h2,p{margin:0}h1{font-size:26px;letter-spacing:.02em}h2{font-size:17px}
header,nav,.row,.actions,.flex{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
header,.row{justify-content:space-between}
header{margin-bottom:20px}
.deliveries{margin-bottom:18px;border:1px solid var(--line);border-radius:14px;padding:16px;background:#fff;color:#203435}
.deliveries summary{cursor:pointer;padding:8px 0;overflow-wrap:anywhere;font-weight:600}
.deliveries h3{font-size:13px;margin:12px 0 0;color:var(--green)}
.delivery{border-top:1px solid var(--line);padding:4px 0}
.delivery pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;max-height:55vh;overflow:auto}
.delivery a{color:var(--green);text-decoration:underline}
button,select,input,textarea{font:inherit;color:inherit;background:white;border:1px solid #cdd8d5;border-radius:8px;padding:8px 11px;max-width:100%;min-width:0}
button,select{cursor:pointer}button:hover{border-color:var(--green)}button:disabled{opacity:.55;cursor:wait}
.primary,[aria-pressed=true]{background:var(--green);color:white;border-color:var(--green)}
small,.hint,footer{color:#617670;font-size:13px}a{color:var(--green)}
section,article,form{background:white;border:1px solid var(--line);border-radius:14px;padding:18px}
.grid{display:grid;grid-template-columns:minmax(250px,1fr) minmax(0,1.6fr);gap:14px;margin-bottom:16px}
section:first-child{background:#123f39;color:white}
section:first-child small{color:#cee3da}
strong{font-size:34px;font-weight:600;font-variant-numeric:tabular-nums}
meter{display:block;width:100%;height:14px;margin:6px 0 12px;accent-color:#61c29e}
nav{margin:16px 0 10px;gap:5px}
nav button{font-size:13px;padding:6px 10px}
.row{border-top:1px solid var(--line);padding:13px 0;flex-wrap:nowrap}
.row:first-child{border-top:none}
.row:last-child{padding-bottom:0}
.task{flex:1;min-width:0;overflow-wrap:anywhere}
.task b{font-size:15px}.task p{color:#536762;margin:3px 0}
.actions{justify-content:flex-end;gap:5px}
.actions button{padding:5px 9px;font-size:13px}
label{display:grid;gap:4px;margin:10px 0;font-size:14px}
label.flex{display:flex}
textarea{resize:vertical;width:100%}
dialog{border:0;padding:0;border-radius:14px;width:min(570px,94vw);color:inherit;max-height:90vh}
dialog::backdrop{background:#10221f88}
.two{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}
#search,#idea{flex:1;min-width:140px}
#notice{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#203435;color:white;padding:10px 18px;border-radius:10px;z-index:10}
#notice:empty{display:none}
footer{margin-top:14px}
.board{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:18px}.board .row{align-items:start;flex-direction:column}.board h2{padding-bottom:10px}
@media(max-width:700px){.grid{grid-template-columns:1fr}.row{align-items:start;flex-direction:column}section,article,form{padding:13px}.two{grid-template-columns:1fr}h1{font-size:22px}}
`
