/* =========================================================
   CAFÉ TÉRMICO — script.js
   Ley de Enfriamiento de Newton aplicada a una taza de café:
   T(t) = Tamb + (T0 - Tamb) * e^(-k t)
   ========================================================= */

(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  /* ---------- referencias DOM ---------- */
  const form        = $("coolingForm");
  const t0Input      = $("t0");
  const tambInput    = $("tamb");
  const kInput       = $("kval");
  const tTargetInput = $("tTarget");

  const btnCalcular = $("btnCalcular");
  const btnLoader   = $("btnLoader");
  const btnEjemplo  = $("btnEjemplo");
  const btnLimpiar  = $("btnLimpiar");

  const readout     = $("readout");
  const statusChip  = $("statusChip");
  const statusDot   = $("statusDot");
  const statusText  = $("statusText");
  const infoChip    = $("infoChip");

  const cupAura     = $("cupAura");
  const cupRimRing  = $("cupRimRing");
  const cupStage    = $("cupStage");

  const chartBox    = $("chartBox");
  const ticketBody  = $("ticketBody");
  const toast       = $("toast");

  const themeToggle = $("themeToggle");
  const themeIcon   = $("themeIcon");

  /* ---------- constantes del negocio ---------- */
  const IDEAL_MIN = 60;   // por debajo de esto, ya se enfrió demasiado
  const IDEAL_MAX = 75;   // por encima de esto, riesgo de quemarse

  const BAND_META = {
    scald: { label: "Muy caliente — espera un poco", key: "scald" },
    ideal: { label: "¡Punto ideal para disfrutarlo!", key: "ideal" },
    warm:  { label: "Se está enfriando, tómalo pronto", key: "warm" },
    cold:  { label: "Ya está frío — considera recalentarlo", key: "cold" }
  };

  let lastResult = null;

  /* =========================================================
     UTILIDADES
     ========================================================= */
  function parseNumber(str){
    if (str === null || str === undefined) return NaN;
    const cleaned = String(str).trim().replace(",", ".");
    if (cleaned === "") return NaN;
    if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return NaN;
    return parseFloat(cleaned);
  }

  function fmt(n, d = 2){
    if (!isFinite(n)) return "—";
    return n.toFixed(d);
  }

  function setError(inputEl, msgEl, message){
    if (message){
      inputEl.classList.add("invalid");
      msgEl.textContent = message;
    } else {
      inputEl.classList.remove("invalid");
      msgEl.textContent = "";
    }
  }

  function showToast(message){
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.remove("show"), 3200);
  }

  function bandFor(temp){
    if (temp > IDEAL_MAX) return "scald";
    if (temp >= IDEAL_MIN) return "ideal";
    if (temp >= 40) return "warm";
    return "cold";
  }

  /* =========================================================
     VALIDACIÓN
     ========================================================= */
  function validate(){
    let ok = true;

    const t0 = parseNumber(t0Input.value);
    if (isNaN(t0)){
      setError(t0Input, $("err-t0"), "Ingresa la temperatura inicial.");
      ok = false;
    } else setError(t0Input, $("err-t0"), "");

    const tamb = parseNumber(tambInput.value);
    if (isNaN(tamb)){
      setError(tambInput, $("err-tamb"), "Ingresa la temperatura ambiente.");
      ok = false;
    } else setError(tambInput, $("err-tamb"), "");

    if (!isNaN(t0) && !isNaN(tamb) && t0 === tamb){
      setError(t0Input, $("err-t0"), "T₀ no puede ser igual a Tamb.");
      ok = false;
    }
    if (!isNaN(t0) && !isNaN(tamb) && t0 < tamb){
      setError(t0Input, $("err-t0"), "El café debe iniciar más caliente que el ambiente.");
      ok = false;
    }

    const k = parseNumber(kInput.value);
    if (isNaN(k)){
      setError(kInput, $("err-kval"), "Ingresa la constante k.");
      ok = false;
    } else if (k <= 0){
      setError(kInput, $("err-kval"), "k debe ser un número positivo.");
      ok = false;
    } else setError(kInput, $("err-kval"), "");

    const tt = parseNumber(tTargetInput.value);
    if (isNaN(tt) || tt < 0){
      setError(tTargetInput, $("err-tTarget"), "Ingresa un tiempo válido (≥ 0).");
      ok = false;
    } else setError(tTargetInput, $("err-tTarget"), "");

    return ok;
  }

  /* =========================================================
     MODELO
     ========================================================= */
  function temperatureAt(t, T0, Tamb, k){
    return Tamb + (T0 - Tamb) * Math.exp(-k * t);
  }

  // tiempo en el que la curva cruza cierta temperatura objetivo (si es alcanzable)
  function timeToReach(target, T0, Tamb, k){
    const ratio = (target - Tamb) / (T0 - Tamb);
    if (ratio <= 0 || ratio >= 1) return null; // no cruza ese umbral en el futuro
    return -Math.log(ratio) / k;
  }

  function runCalculation(){
    if (!validate()){ showToast("Revisa los datos marcados en el formulario."); return; }

    const T0 = parseNumber(t0Input.value);
    const Tamb = parseNumber(tambInput.value);
    const k = parseNumber(kInput.value);
    const tTarget = parseNumber(tTargetInput.value);
    const Tfinal = temperatureAt(tTarget, T0, Tamb, k);

    const tToIdealMax = timeToReach(IDEAL_MAX, T0, Tamb, k); // cuándo deja de quemar
    const tToIdealMin = timeToReach(IDEAL_MIN, T0, Tamb, k); // cuándo deja de ser ideal

    lastResult = { T0, Tamb, k, tTarget, Tfinal, tToIdealMax, tToIdealMin };

    renderTicket(lastResult);
    renderCup(Tfinal);
    renderInfoChip(lastResult);
    renderChart(lastResult);
  }

  /* =========================================================
     TAZA + VAPOR
     ========================================================= */
  function renderCup(temp){
    const b = bandFor(temp);
    readout.textContent = fmt(temp, 1) + " °C";

    cupAura.setAttribute("class", "cup-aura " + b);
    cupRimRing.setAttribute("class", "cup-rim-ring " + b);

    statusChip.setAttribute("class", "status-chip " + b);
    statusText.textContent = BAND_META[b].label;

    // intensidad del vapor según qué tan caliente está
    cupStage.classList.remove("steam-on");
    if (b === "scald" || b === "ideal"){
      cupStage.classList.add("steam-on");
    }
    // en banda ideal reducimos ligeramente el vapor visible (menos wisps activos)
    document.querySelectorAll(".steam-path").forEach((p, i) => {
      p.style.display = (b === "scald") ? "block" : (b === "ideal" && i < 2) ? "block" : (b === "warm" && i < 1) ? "block" : "none";
    });
  }

  function renderInfoChip(r){
    const { T0, Tamb, tToIdealMax, tToIdealMin, tTarget } = r;
    let msg;
    if (tTarget < (tToIdealMax || 0)){
      msg = tToIdealMax !== null
        ? `☕ Estará en punto para tomarlo en ≈ ${fmt(tToIdealMax,1)} min desde que se sirvió.`
        : `☕ Este café ya nace dentro del rango ideal.`;
    } else if (tToIdealMin !== null && tTarget < tToIdealMin){
      msg = `☕ Seguirá en su punto ideal hasta ≈ ${fmt(tToIdealMin,1)} min.`;
    } else if (tToIdealMin !== null){
      msg = `☕ Pasó el punto ideal alrededor del minuto ${fmt(tToIdealMin,1)}.`;
    } else {
      msg = `☕ Con estos datos, la bebida no llega a los ${IDEAL_MIN}°C — revisa T₀ y Tamb.`;
    }
    infoChip.textContent = msg;
  }

  /* =========================================================
     RECIBO
     ========================================================= */
  function ticketLine(num, title, note, formula, result){
    return `<div class="ticket-line">
      <span class="ticket-num">${num}</span>
      <h3 class="ticket-title">${title}</h3>
      ${note ? `<p class="ticket-note">${note}</p>` : ""}
      ${formula ? `<div class="ticket-formula">${formula}</div>` : ""}
      ${result ? `<div class="ticket-formula">${result}</div>` : ""}
    </div>`;
  }

  function renderTicket(r){
    const { T0, Tamb, k, tTarget, Tfinal, tToIdealMax, tToIdealMin } = r;
    let html = "";

    html += ticketLine("Pedido 01", "Datos de la bebida",
      `T₀ = ${fmt(T0)} °C &nbsp;·&nbsp; T<sub>amb</sub> = ${fmt(Tamb)} °C &nbsp;·&nbsp; k = ${fmt(k,4)} min⁻¹ &nbsp;·&nbsp; t = ${fmt(tTarget)} min`
    );

    html += ticketLine("Pedido 02", "Modelo de enfriamiento",
      "La ley de Newton dice que la bebida pierde calor a una tasa proporcional a la diferencia con el ambiente:",
      "dT/dt = −k (T − T_amb)",
      "T(t) = T_amb + (T₀ − T_amb) · e^(−k t)"
    );

    html += ticketLine("Pedido 03", "Sustitución de tus valores",
      "Se reemplazan los datos del pedido en la fórmula general:",
      `T(t) = ${fmt(Tamb)} + (${fmt(T0 - Tamb)}) · e^(−${fmt(k,4)} t)`
    );

    html += ticketLine("Pedido 04", `Evaluación en t = ${fmt(tTarget)} min`,
      "Se sustituye el tiempo solicitado:",
      `T(${fmt(tTarget)}) = ${fmt(Tamb)} + (${fmt(T0 - Tamb)}) · e^(−${fmt(k,4)} × ${fmt(tTarget)})`
    );

    html += `<div class="ticket-line">
      <span class="ticket-num">Pedido 05</span>
      <h3 class="ticket-title">Temperatura servida</h3>
      <div class="ticket-result">${fmt(Tfinal)} °C</div>
    </div>`;

    const rangeNote = (tToIdealMax !== null && tToIdealMin !== null)
      ? `Ventana ideal (${IDEAL_MIN}–${IDEAL_MAX} °C): del minuto ${fmt(tToIdealMax,1)} al ${fmt(tToIdealMin,1)}.`
      : `Con estos parámetros la bebida no atraviesa la ventana ideal de ${IDEAL_MIN}–${IDEAL_MAX} °C.`;

    html += ticketLine("Nota", "Recomendación del barista", rangeNote);

    ticketBody.innerHTML = html;
  }

  /* =========================================================
     GRÁFICA (SVG dibujado a mano, sin librerías)
     ========================================================= */
  function renderChart(r){
    const { T0, Tamb, k, tTarget, Tfinal } = r;

    const W = 640, H = 220, PAD = 34;
    const maxT = Math.max(tTarget * 1.3, tTarget + 5, 12);
    const points = 60;

    const temps = [];
    for (let i = 0; i <= points; i++){
      const t = (maxT / points) * i;
      temps.push(temperatureAt(t, T0, Tamb, k));
    }

    const tMax = Math.max(T0, Tamb) + 4;
    const tMin = Math.min(Tamb, T0) - 4;
    const xAt = (t) => PAD + (t / maxT) * (W - PAD * 2);
    const yAt = (temp) => H - PAD - ((temp - tMin) / (tMax - tMin)) * (H - PAD * 2);

    let curve = "";
    let area = `M ${xAt(0)} ${yAt(temps[0])} `;
    temps.forEach((temp, i) => {
      const t = (maxT / points) * i;
      const cmd = (i === 0 ? "M" : "L");
      curve += `${cmd} ${xAt(t).toFixed(1)} ${yAt(temp).toFixed(1)} `;
      if (i > 0) area += `L ${xAt(t).toFixed(1)} ${yAt(temp).toFixed(1)} `;
    });
    area += `L ${xAt(maxT).toFixed(1)} ${yAt(tMin).toFixed(1)} L ${xAt(0).toFixed(1)} ${yAt(tMin).toFixed(1)} Z`;

    const bandTop = Math.min(yAt(IDEAL_MAX), H - PAD);
    const bandHeight = Math.max(yAt(IDEAL_MIN) - yAt(IDEAL_MAX), 0);

    const markerX = xAt(Math.min(tTarget, maxT));
    const markerY = yAt(Tfinal);

    chartBox.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Curva de temperatura contra tiempo">
        <defs>
          <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.55"/>
            <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
          </linearGradient>
        </defs>

        <rect x="${PAD}" y="${bandTop.toFixed(1)}" width="${(W - PAD*2).toFixed(1)}" height="${bandHeight.toFixed(1)}" class="chart-ideal-band"/>
        <text x="${W - PAD}" y="${(bandTop + 14).toFixed(1)}" text-anchor="end" class="chart-label">zona ideal ${IDEAL_MIN}–${IDEAL_MAX}°C</text>

        <line x1="${PAD}" y1="${yAt(Tamb).toFixed(1)}" x2="${W-PAD}" y2="${yAt(Tamb).toFixed(1)}" class="chart-amb-line"/>
        <text x="${PAD}" y="${(yAt(Tamb) - 6).toFixed(1)}" class="chart-label">T amb ${fmt(Tamb,0)}°C</text>

        <path d="${area}" fill="url(#chartFill)" class="chart-fill"/>
        <path d="${curve}" class="chart-curve"/>

        <circle cx="${markerX.toFixed(1)}" cy="${markerY.toFixed(1)}" r="5" class="chart-marker"/>
        <text x="${Math.min(markerX + 8, W - 60)}" y="${(markerY - 10).toFixed(1)}" class="chart-label">t=${fmt(tTarget,1)} · ${fmt(Tfinal,1)}°C</text>

        <text x="${PAD}" y="${H - 8}" class="chart-label">0 min</text>
        <text x="${W - PAD}" y="${H - 8}" text-anchor="end" class="chart-label">${fmt(maxT,0)} min</text>
      </svg>`;
  }

  /* =========================================================
     EVENTOS UI
     ========================================================= */
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    btnCalcular.querySelector(".btn-label").style.opacity = "0.4";
    btnLoader.hidden = false;
    btnCalcular.disabled = true;

    setTimeout(() => {
      runCalculation();
      btnLoader.hidden = true;
      btnCalcular.querySelector(".btn-label").style.opacity = "1";
      btnCalcular.disabled = false;
    }, 380);
  });

  btnEjemplo.addEventListener("click", () => {
    t0Input.value = "92";
    tambInput.value = "23";
    kInput.value = "0.09";
    tTargetInput.value = "8";
    form.requestSubmit();
  });

  btnLimpiar.addEventListener("click", () => {
    form.reset();
    [t0Input, tambInput, kInput, tTargetInput].forEach(el => el.classList.remove("invalid"));
    document.querySelectorAll(".error-msg").forEach(el => el.textContent = "");

    readout.textContent = "— °C";
    statusChip.setAttribute("class", "status-chip ideal");
    statusText.textContent = "Esperando un pedido…";
    infoChip.textContent = "☕ Completa el formulario para ver la predicción.";
    cupAura.setAttribute("class", "cup-aura ideal");
    cupRimRing.setAttribute("class", "cup-rim-ring ideal");
    cupStage.classList.remove("steam-on");

    ticketBody.innerHTML = `<p class="empty-state">Completa el pedido y presiona <strong>Calcular</strong> para ver el desarrollo completo aquí.</p>`;
    chartBox.innerHTML = "";
    lastResult = null;
  });

  themeToggle.addEventListener("click", () => {
    const html = document.documentElement;
    const isLight = html.getAttribute("data-theme") === "light";
    if (isLight){
      html.removeAttribute("data-theme");
      themeIcon.textContent = "🌙";
    } else {
      html.setAttribute("data-theme", "light");
      themeIcon.textContent = "☀️";
    }
    if (lastResult) renderChart(lastResult);
  });

  [t0Input, tambInput, kInput, tTargetInput].forEach(el => {
    el.addEventListener("input", () => el.classList.remove("invalid"));
  });

})();
