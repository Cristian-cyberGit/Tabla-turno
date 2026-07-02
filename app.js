// ==========================================================================
// Goodyear Premium Dark ASRS Dashboard JavaScript Logic
// ==========================================================================

// Global state variables
let robotKPIChart = null;
let selectedMachine = null;
let cachedRatesData = null;
let cachedRatesIsReal = false;
let cachedRatesShift = "";
let hasUserManuallyChangedShift = false;

// Realistic mock database for shift hourly rates (Entrada & Salida Rates/min)
const shiftFlowData = {
  manana: {
    labels: ["06:00", "07:00", "08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00"],
    entrada: [5.8, 6.5, 8.2, 7.5, 6.0, 7.8, 6.4, 5.9, 4.8],
    salida: [4.5, 5.2, 7.0, 7.8, 6.2, 6.8, 6.0, 5.5, 4.2]
  },
  tarde: {
    labels: ["14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "21:00", "22:00"],
    entrada: [7.2, 8.8, 7.5, 6.0, 6.8, 9.5, 8.9, 7.4, 5.5],
    salida: [6.0, 7.5, 8.0, 6.5, 5.8, 8.2, 9.4, 7.5, 5.0]
  },
  noche: {
    labels: ["22:00", "23:00", "00:00", "01:00", "02:00", "03:00", "04:00", "05:00", "06:00"],
    entrada: [5.5, 4.8, 8.6, 9.2, 8.8, 8.8, 4.5, 5.0, 5.8],
    salida: [4.0, 3.5, 5.5, 5.1, 5.6, 5.4, 3.8, 4.2, 4.8]
  }
};

// Event logs to simulate detailed machine histories for the drawer
const machineEventLogs = {
  "L504-CRANE01": [
    { time: "14:05", desc: "Inicio de ciclo automático" },
    { time: "15:30", desc: "Ajuste de velocidad por carga pesada" },
    { time: "19:40", desc: "Lubricación preventiva de rieles realizada" }
  ],
  "L504-CRANE02": [
    { time: "14:15", desc: "Reinicio de sistema completado" },
    { time: "16:22", desc: "Falla temporal: Ajuste de sensor de proximidad (duración: 0.5h)" },
    { time: "16:52", desc: "Retorno a operación normal" }
  ],
  "L504-CRANE03": [
    { time: "14:00", desc: "Operación normal en curso" },
    { time: "18:10", desc: "Alerta: Error de comunicación PLC Profinet" },
    { time: "18:12", desc: "Máquina Detenida (E-Stop activado por comunicación)" },
    { time: "18:15", desc: "Ingeniero de soporte asignado al módulo ASRS" }
  ],
  "L504-CRANE04": [
    { time: "14:00", desc: "Modo automático al 100% de capacidad" },
    { time: "20:00", desc: "Cambio de coordenadas de destino" }
  ],
  "L504-CRANE07": [
    { time: "14:00", desc: "Inicia turno con eficiencia reducida" },
    { time: "17:15", desc: "Pico de corriente detectado en motor de elevación" },
    { time: "17:20", desc: "Detención automática de seguridad (Sobrecorriente)" },
    { time: "17:35", desc: "Mantenimiento mecánico en sitio evaluando bobinado" }
  ]
};

// Default generic events for machines without custom logs
const getGenericEvents = (machine) => {
  if (machine.status === "Running") {
    return [
      { time: "14:00", desc: "Cambio de turno - Operador asignado" },
      { time: "15:45", desc: "Ciclos de entrada/salida estables" },
      { time: "19:12", desc: "Señal de comunicación óptima" }
    ];
  } else {
    return [
      { time: "14:00", desc: "Operando de forma estándar" },
      { time: "16:45", desc: "Detención por falla: " + machine.lastFailure },
      { time: "17:00", desc: "Equipo en espera de diagnóstico o repuesto" }
    ];
  }
};

// Migrate crossed localStorage keys
function migrateLocalStorageData() {
  let migratedCount = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith("sbs_comment_")) {
      const parts = key.split("_"); // ["sbs", "comment", shift, hour]
      if (parts.length >= 4) {
        const shift = parts[2];
        const hour = parts.slice(3).join("_");
        
        const commentKey = `sbs_comment_${shift}_${hour}`;
        const interventionKey = `sbs_intervention_${shift}_${hour}`;
        const noticeKey = `sbs_notice_${shift}_${hour}`;
        
        const currentCommentVal = localStorage.getItem(commentKey);
        const currentInterventionVal = localStorage.getItem(interventionKey);
        const currentNoticeVal = localStorage.getItem(noticeKey);
        
        let isCrossed = false;
        if (currentCommentVal && (/^\d+$/.test(currentCommentVal) || currentCommentVal.startsWith("AV-"))) {
          isCrossed = true;
        } else if (currentInterventionVal && (
          currentInterventionVal.includes("Turno") ||
          currentInterventionVal.includes("Plummer") ||
          currentInterventionVal.includes("Robot") ||
          currentInterventionVal.includes("Pérdida") ||
          currentInterventionVal.includes("Atasco") ||
          currentInterventionVal.includes("Parada") ||
          currentInterventionVal.includes("Falla") ||
          currentInterventionVal.includes("normal") ||
          currentInterventionVal.includes("bajo") ||
          currentInterventionVal.includes("meta")
        )) {
          isCrossed = true;
        }
        
        if (isCrossed) {
          const oldComment = currentCommentVal; // contains Aviso
          const oldIntervention = currentInterventionVal; // contains Comment
          const oldNotice = currentNoticeVal; // contains Time
          
          if (oldIntervention !== null) localStorage.setItem(commentKey, oldIntervention);
          if (oldNotice !== null) localStorage.setItem(interventionKey, oldNotice);
          if (oldComment !== null) localStorage.setItem(noticeKey, oldComment);
          migratedCount++;
        }
      }
    }
  }
  if (migratedCount > 0) {
    console.log(`Migrated ${migratedCount} crossed SBS records in localStorage.`);
  }
}

// Document Loaded Init
document.addEventListener("DOMContentLoaded", async () => {
  migrateLocalStorageData();
  await loadHandoverState();
  initKPIs();
  
  // Fetch real-time spare parts stock from MRO server
  updateSparePartsInventory();
  
  // Dynamically select default shift based on current local hour
  const currentHour = new Date().getHours();
  let defaultShift = "tarde";
  if (currentHour >= 6 && currentHour < 14) {
    defaultShift = "manana";
  } else if (currentHour >= 14 && currentHour < 22) {
    defaultShift = "tarde";
  } else {
    defaultShift = "noche";
  }
  
  // Set select value
  const shiftSelect = document.getElementById("shift-select");
  if (shiftSelect) {
    shiftSelect.value = defaultShift;
  }
  
  initFlowChart(defaultShift);
  renderMachinesGrid();

  // Populate the Chart selector dynamically with all robots and cranes
  populateRobotChartSelector();

  // Initialize Press Robot State Chart
  updateRobotChart("L504-600B");

  // Event Listeners
  document.getElementById("shift-select").addEventListener("change", handleShiftChange);
  document.getElementById("machine-search").addEventListener("input", filterAndRender);
  document.getElementById("status-filter").addEventListener("change", filterAndRender);
  document.getElementById("close-drawer-btn").addEventListener("click", closeDrawer);

  const robotChartSelect = document.getElementById("robot-chart-select");
  if (robotChartSelect) {
    robotChartSelect.addEventListener("change", (e) => {
      updateRobotChart(e.target.value);
    });
  }

  // Category Tab Button Event Listeners
  const categoryTabs = document.querySelectorAll(".category-tab");
  categoryTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      categoryTabs.forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      filterAndRender();
    });
  });

  // Delegation for SBS table inline edits
  const tableBody = document.getElementById("sbs-table-body");
  if (tableBody) {
    tableBody.addEventListener("blur", (e) => {
      const target = e.target;
      if (target.hasAttribute("contenteditable")) {
        const hour = target.dataset.hour;
        const col = target.dataset.col;
        const value = target.innerText.trim();
        const currentShift = document.getElementById("shift-select").value;
        
        if (col === "comment") {
          setHandoverVal("sbsData", `sbs_comment_${currentShift}_${hour}`, value);
        } else if (col === "sap") {
          setHandoverVal("sbsData", `sbs_sap_${currentShift}_${hour}`, value);
        } else if (col === "intervention") {
          setHandoverVal("sbsData", `sbs_intervention_${currentShift}_${hour}`, value);
        } else if (col === "notice") {
          setHandoverVal("sbsData", `sbs_notice_${currentShift}_${hour}`, value);
        }
      }
    }, true); // Blur doesn't bubble, use capture phase!
  }
  
  // Initialize SPA view navigation
  initViewNavigation();

  // Setup SAP modal close/cancel and form submission
  const closeSapBtn = document.getElementById("close-sap-modal-btn");
  if (closeSapBtn) {
    closeSapBtn.addEventListener("click", closeSapCreateModal);
  }
  const cancelSapBtn = document.getElementById("cancel-sap-modal-btn");
  if (cancelSapBtn) {
    cancelSapBtn.addEventListener("click", closeSapCreateModal);
  }
  const sapForm = document.getElementById("sap-create-form");
  if (sapForm) {
    sapForm.addEventListener("submit", handleSapCreateSubmit);
  }

  // Start background polling for real-time synchronization
  startHandoverStatePolling();

  // Start Live Reload checking for file changes
  startLiveReload();
});

// Calculate and render top KPI values
function initKPIs() {
  // Calculando eficiencia promedio de las máquinas permitidas
  const efficiencies = machinesData.map(m => m.efficiency);
  const avgEfficiency = (efficiencies.reduce((a, b) => a + b, 0) / efficiencies.length).toFixed(1);
  document.getElementById("avg-efficiency").innerText = `${avgEfficiency}%`;

  // Cantidad de equipos detenidos
  const stoppedCount = machinesData.filter(m => m.status === "Stopped").length;
  document.getElementById("stopped-count").innerText = stoppedCount;

  // Trend status text
  const stoppedTrend = document.getElementById("stopped-trend");
  if (stoppedCount === 0) {
    stoppedTrend.innerHTML = `<i class="fa-solid fa-circle-check"></i> Operación óptima`;
    stoppedTrend.className = "kpi-trend trend-up";
  } else if (stoppedCount <= 2) {
    stoppedTrend.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> Bajo control`;
    stoppedTrend.className = "kpi-trend trend-stable";
  } else {
    stoppedTrend.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> Requiere atención inmediata`;
    stoppedTrend.className = "kpi-trend trend-down";
  }
}

// Initialize flow rate Chart (Chart.js)
async function initFlowChart(shiftKey) {
  let data;
  let isReal = false;
  
  try {
    const res = await fetch(`/api/rates?shift=${shiftKey}`);
    if (!res.ok) throw new Error("API failed");
    data = await res.json();
    isReal = data.is_real_data;
    console.log("Cargados datos reales de la API ASRS:", data);
  } catch (err) {
    console.warn("No se pudo conectar a la API. Usando datos simulados de respaldo.", err);
    data = shiftFlowData[shiftKey];
  }

  // Store in cache for quick background polls
  cachedRatesData = data;
  cachedRatesIsReal = isReal;
  cachedRatesShift = shiftKey;

  // Fetch real-time Crane operational metrics from Aisle History API
  try {
    const craneRes = await fetch(`/api/cranes?shift=${shiftKey}`);
    if (craneRes.ok) {
      const craneData = await craneRes.json();
      console.log("Cargados datos reales de Ocupación de Grúas ASRS:", craneData);
      
      // Update global machinesData for all machines
      machinesData.forEach(machine => {
        let realStatus = null;
        
        // 1. Try direct match in machines dictionary
        if (craneData.machines && craneData.machines[machine.id]) {
          realStatus = craneData.machines[machine.id];
        } 
        // 2. Fallback to cranes dictionary if it's a crane
        else {
          const mType = machine.type.toLowerCase();
          if (mType.includes("crane") || mType.includes("grúa")) {
            const match = machine.id.match(/CRANE(\d+)/i);
            if (match) {
              const aisleNum = parseInt(match[1]).toString(); // e.g. "9"
              realStatus = craneData.cranes ? craneData.cranes[aisleNum] : null;
            }
          }
        }

        // Apply status and efficiency updates
        if (realStatus) {
          machine.efficiency = realStatus.efficiency;
          machine.stoppedTime = realStatus.stopped_time_str;
          machine.status = realStatus.status;
          
          if (realStatus.status === "Stopped") {
            if (machine.id.includes("CRANE04")) {
              machine.lastFailure = "Detención prolongada Aisle 4 (Crítica)";
            } else if (machine.id.includes("CRANE09")) {
              machine.lastFailure = "Falla de posicionamiento vertical";
            } else if (machine.id.includes("600A")) {
              machine.lastFailure = "Fallo en pinza neumática";
            } else {
              machine.lastFailure = realStatus.last_failure || "Alerta del sistema";
            }
          } else {
            machine.lastFailure = "Ninguna";
          }
        }
      });
      
      // Recompute KPIs and re-render grid to reflect live Crane rates
      initKPIs();
      filterAndRender();
    }
  } catch (err) {
    console.warn("No se pudo conectar a la API de historial de Grúas. Usando datos por defecto.", err);
  }

  // Draw table using extracted function
  renderSbsTable(shiftKey, data, isReal);
}

// Render the SBS Table UI using cached or loaded rates data
function renderSbsTable(shiftKey, data, isReal) {
  if (!data) return;

  // Update connection badge based on status
  const liveIndicator = document.querySelector(".live-indicator");
  if (liveIndicator) {
    if (isReal) {
      liveIndicator.innerHTML = '<span class="indicator-dot blinking" style="background-color: var(--status-running)"></span><span>CONECTADO API</span>';
      liveIndicator.style.color = "var(--status-running)";
      liveIndicator.style.backgroundColor = "rgba(16, 185, 129, 0.1)";
      liveIndicator.style.borderColor = "rgba(16, 185, 129, 0.2)";
    } else {
      liveIndicator.innerHTML = '<span class="indicator-dot blinking" style="background-color: var(--status-stopped)"></span><span>MODO RESPALDO</span>';
      liveIndicator.style.color = "var(--status-stopped)";
      liveIndicator.style.backgroundColor = "rgba(239, 68, 68, 0.1)";
      liveIndicator.style.borderColor = "rgba(239, 68, 68, 0.2)";
    }
  }

  // Calculate average rates for KPIs (excluding future hours with 0 value to not drag down average)
  const activeIn = data.entrada.filter(v => v > 0);
  const activeOut = data.salida.filter(v => v > 0);
  const avgIn = activeIn.length > 0 ? (activeIn.reduce((a, b) => a + b, 0) / activeIn.length) : 0;
  const avgOut = activeOut.length > 0 ? (activeOut.reduce((a, b) => a + b, 0) / activeOut.length) : 0;
  document.getElementById("total-entradas").innerText = avgIn.toFixed(1);
  document.getElementById("total-salidas").innerText = avgOut.toFixed(1);

  // Populate the SBS detailed intervals table dynamically (matching the exact layout)
  const tableBody = document.getElementById("sbs-table-body");
  if (tableBody) {
    let tableHTML = "";
    
    // Constant targets/metas from Goodyear system
    const inboundMeta = 11.0;
    const outboundMeta = 7.5;
    
    for (let i = 0; i < data.labels.length; i++) {
      const startHourStr = data.labels[i];
      let startHour = parseInt(startHourStr.split(":")[0]);
      let endHour = (startHour + 1) % 24;
      const endHourStr = (endHour < 10 ? '0' : '') + endHour + ':00';
      
      const inVal = data.entrada[i];
      const outVal = data.salida[i];
      
      // Determine badge styling based on target meta (pink/red alert if below meta, brand blue/yellow if above)
      const inBadgeClass = inVal < inboundMeta ? "rate-badge alert" : "rate-badge inbound";
      const outBadgeClass = outVal < outboundMeta ? "rate-badge alert" : "rate-badge outbound";
      
      // Dynamic comments explaining the state
      let comment = "Operación Normal";
      if (inVal === 0 && outVal === 0) {
        comment = "Pendiente / Turno Futuro";
      } else if (inVal < inboundMeta && outVal < outboundMeta) {
        comment = "Tasa Limitada (Bajo Meta)";
      } else if (inVal < inboundMeta) {
        comment = "Inbound bajo meta";
      } else if (outVal < outboundMeta) {
        comment = "Outbound bajo meta";
      } else {
        comment = "Cumplimiento Óptimo";
      }
      
      // SAP Code cell
      const sapCode = `SAP-AS-${100 + i * 7}`;
      
      // Default Tiempo Intervención & Avisos SAP
      const isCritical = (inVal < inboundMeta || outVal < outboundMeta) && !(inVal === 0 && outVal === 0);
      const defaultIntervention = isCritical ? `${10 + (i % 3) * 5} min` : "-";
      const defaultNotice = isCritical ? `AV-4008${i}` : "-";
      
      // Check if user has a custom saved comment, SAP code, intervention, or notice in shared handoverState
      const savedComment = getHandoverVal("sbsData", `sbs_comment_${shiftKey}_${startHourStr}`, null);
      const savedSap = getHandoverVal("sbsData", `sbs_sap_${shiftKey}_${startHourStr}`, null);
      const savedIntervention = getHandoverVal("sbsData", `sbs_intervention_${shiftKey}_${startHourStr}`, null);
      const savedNotice = getHandoverVal("sbsData", `sbs_notice_${shiftKey}_${startHourStr}`, null);
      
      const activeComment = savedComment !== null ? savedComment : comment;
      const activeSap = savedSap !== null ? savedSap : sapCode;
      const activeIntervention = savedIntervention !== null ? savedIntervention : defaultIntervention;
      const activeNotice = savedNotice !== null ? savedNotice : defaultNotice;
      
      tableHTML += `
        <tr>
          <td style="font-weight: 700; color: var(--text-muted);">${startHourStr}</td>
          <td style="font-weight: 700; color: var(--text-muted);">${endHourStr}</td>
          <td><span class="${inBadgeClass}">${inVal.toFixed(1)}</span></td>
          <td style="font-weight: 600; color: var(--text-muted);">${inboundMeta.toFixed(1)}</td>
          <td><span class="${outBadgeClass}">${outVal.toFixed(1)}</span></td>
          <td style="font-weight: 600; color: var(--text-muted);">${outboundMeta.toFixed(1)}</td>
          <td class="comment-cell" contenteditable="true" data-hour="${startHourStr}" data-col="comment" onkeydown="preventEnterBlur(event)">${activeComment}</td>
          <td class="intervention-cell" contenteditable="true" data-hour="${startHourStr}" data-col="intervention" onkeydown="preventEnterBlur(event)">${activeIntervention}</td>
          <td>
            <div class="sap-cell-container">
              <span class="sap-code-cell" contenteditable="true" data-hour="${startHourStr}" data-col="sap" onkeydown="preventEnterBlur(event)" style="${activeSap.toUpperCase().startsWith("OT-") ? 'color: #10b981; background-color: rgba(16, 185, 129, 0.05); font-weight: 700;' : ''}">${activeSap}</span>
              ${(!activeSap.toUpperCase().startsWith("OT-") && activeSap !== "-") ? `
                <button class="sap-btn" onclick="openSapCreateModal('${shiftKey}', '${startHourStr}', '${activeSap}', '${activeComment.replace(/'/g, "\\'")}')" title="Generar Orden de Trabajo en SAP">
                  <i class="fa-solid fa-bolt"></i>
                </button>
              ` : ''}
            </div>
          </td>
          <td><span class="notice-code-cell" contenteditable="true" data-hour="${startHourStr}" data-col="notice" onkeydown="preventEnterBlur(event)">${activeNotice}</span></td>
        </tr>
      `;
    }
    tableBody.innerHTML = tableHTML;
  }
}

// Handle Shift Selector Change
function handleShiftChange(e) {
  hasUserManuallyChangedShift = true; // Pause auto shift changes since user interacted
  const selectedShift = e.target.value;
  initFlowChart(selectedShift);
}

// Render dynamic Machine Grid
function renderMachinesGrid(filteredData = machinesData) {
  const gridContainer = document.getElementById("machines-grid");
  gridContainer.innerHTML = "";

  if (filteredData.length === 0) {
    gridContainer.innerHTML = `
      <div class="no-results" style="grid-column: 1 / -1; text-align: center; padding: 40px; color: var(--text-muted);">
        <i class="fa-solid fa-circle-question" style="font-size: 32px; margin-bottom: 12px; color: var(--secondary);"></i>
        <p>No se encontraron máquinas con los filtros actuales.</p>
      </div>
    `;
    return;
  }

  filteredData.forEach(machine => {
    const card = document.createElement("div");
    card.className = `machine-card ${selectedMachine && selectedMachine.id === machine.id ? 'selected' : ''}`;
    card.dataset.id = machine.id;

    // Define performance bar color class based on efficiency
    let perfClass = "high";
    if (machine.efficiency < 80) perfClass = "low";
    else if (machine.efficiency < 90) perfClass = "mid";

    card.innerHTML = `
      <div class="machine-card-header">
        <div>
          <h4>${machine.name}</h4>
          <span class="machine-type">${machine.type}</span>
        </div>
        <span class="status-badge ${machine.status.toLowerCase()}">
          <span class="indicator-dot ${machine.status === 'Running' ? 'blinking' : ''}" style="background-color: var(--status-${machine.status.toLowerCase()})"></span>
          ${machine.status === 'Running' ? 'RUN' : 'STOP'}
        </span>
      </div>
      <div class="machine-perf">
        <div class="perf-bar-label">
          <span>Funcionamiento</span>
          <span class="perf-percentage">${machine.efficiency}%</span>
        </div>
        <div class="perf-bar-outer">
          <div class="perf-bar-inner ${perfClass}" style="width: ${machine.efficiency}%"></div>
        </div>
      </div>
    `;

    // Click event to show detailed sidebar
    card.addEventListener("click", () => handleMachineSelection(machine, card));
    gridContainer.appendChild(card);
  });
}

// Filter machines by Search String, Category Tab and Status
function filterAndRender() {
  const searchStr = document.getElementById("machine-search").value.toLowerCase();
  const statusFilter = document.getElementById("status-filter").value;
  
  // Find active category tab
  const activeTab = document.querySelector(".category-tab.active");
  const categoryFilter = activeTab ? activeTab.dataset.category : "all";

  const filtered = machinesData.filter(machine => {
    const matchesSearch = machine.name.toLowerCase().includes(searchStr) || 
                          machine.id.toLowerCase().includes(searchStr) ||
                          machine.type.toLowerCase().includes(searchStr);
                          
    const matchesStatus = statusFilter === "all" || machine.status === statusFilter;
    
    // Categorize machines based on selected category tab
    let matchesCategory = false;
    const mType = machine.type.toLowerCase();
    
    if (categoryFilter === "all") {
      matchesCategory = true;
    } else if (categoryFilter === "crane") {
      matchesCategory = mType.includes("crane") || mType.includes("grúa");
    } else if (categoryFilter === "press_robot") {
      matchesCategory = mType.includes("robot") && (mType.includes("prensa") || machine.name.includes("PRESS"));
    } else if (categoryFilter === "horseshoe") {
      matchesCategory = mType.includes("horseshoe") || mType.includes("herradura");
    } else if (categoryFilter === "plummer") {
      matchesCategory = mType.includes("plummer") || mType.includes("chumadera") || mType.includes("lubricadora") || mType.includes("servidores") || mType.includes("máquina plummer");
    } else if (categoryFilter === "load_robot") {
      matchesCategory = mType.includes("carga") || mType.includes("load");
    } else if (categoryFilter === "unload_robot") {
      matchesCategory = mType.includes("descarga") || mType.includes("unload");
    }

    return matchesSearch && matchesStatus && matchesCategory;
  });

  renderMachinesGrid(filtered);
}

// Handle Machine Card Click - Opens drawer and fills independent analysis with tab support
function handleMachineSelection(machine, cardElement) {
  selectedMachine = machine;
  const mType = machine.type.toLowerCase();

  // Update selected class in grid
  document.querySelectorAll(".machine-card").forEach(c => c.classList.remove("selected"));
  cardElement.classList.add("selected");

  // Populate Sidebar Drawer
  const drawer = document.getElementById("details-drawer");
  drawer.classList.remove("collapsed");

  // Calculate Ring dashoffset
  const radius = 45;
  const circumference = 2 * Math.PI * radius; // 282.7
  const offset = circumference - (machine.efficiency / 100) * circumference;

  // Retrieve event logs for this machine
  const logs = machineEventLogs[machine.id] || getGenericEvents(machine);
  let timelineHTML = "";
  
  logs.forEach((log, index) => {
    timelineHTML += `
      <div class="timeline-node ${index === 0 ? 'active' : ''}">
        <span class="node-time">${log.time}</span>
        <span class="node-desc">${log.desc}</span>
      </div>
    `;
  });

  // Stopped Falla Block
  let failureHTML = "";
  if (machine.status === "Stopped") {
    failureHTML = `
      <div class="drawer-falla-section" style="margin-bottom: 24px;">
        <h5><i class="fa-solid fa-triangle-exclamation"></i> Detalle de Detención</h5>
        <div class="alert-message-box">
          <i class="fa-solid fa-circle-exclamation"></i>
          <div>
            <strong>${machine.lastFailure}</strong>
            <span>Tiempo detenido: <strong>${machine.stoppedTime}</strong> en este turno.</span>
          </div>
        </div>
      </div>
    `;
  } else {
    failureHTML = `
      <div class="drawer-falla-section" style="margin-bottom: 24px;">
        <h5><i class="fa-solid fa-circle-check" style="color: var(--status-running)"></i> Estado del Equipo</h5>
        <p style="font-size: 13px; color: var(--text-muted); line-height: 1.4;">
          El equipo está operando dentro del rango óptimo. No se registran fallas críticas activas en este turno.
        </p>
      </div>
    `;
  }

  // Define OTs, Avisos SAP, and zero stock Spares based on machine type with shared handoverState persistence
  let mData = getHandoverVal("machineMaintenance", `maintenance_data_${machine.id}`, null);
  if (!mData) {
    let defaultOts = [];
    let defaultAvisos = [];
    let defaultSpares = [];
    
    if (mType.includes("crane") || mType.includes("grúa") || mType.includes("asrs")) {
      defaultOts = [
        { id: "OT-1045231", desc: "Reemplazo de escobillas de carbón en zapata colectora" },
        { id: "OT-1045288", desc: "Calibración de sensor láser SICK de distancia" }
      ];
      defaultAvisos = [
        { id: "AV-4001254", desc: "Ruido anómalo en reductor de traslación" },
        { id: "AV-4001290", desc: "Desviación de alineación de riel guía" }
      ];
      defaultSpares = [
        { name: "Zapata Colectora de Corriente 80A", sap: "SAP-1002345" },
        { name: "Sensor Láser de Distancia SICK", sap: "SAP-1005891" },
        { name: "Rueda de Fricción Vulkollan 280mm", sap: "SAP-1009988" }
      ];
    } else if (mType.includes("herradura") || mType.includes("horseshoe")) {
      defaultOts = [
        { id: "OT-1046102", desc: "Reemplazo de cadena de transmisión principal" },
        { id: "OT-1046199", desc: "Alineación de horquillas de carga de estiba" }
      ];
      defaultAvisos = [
        { id: "AV-4002120", desc: "Desgaste excesivo en zapatas de frenado" },
        { id: "AV-4002155", desc: "Vibración excesiva en rodillo de reenvío" }
      ];
      defaultSpares = [
        { name: "Cadena de Transmisión Dúplex 1\"", sap: "SAP-2001456" },
        { name: "Rodamiento Cónico SKF 30208", sap: "SAP-2009841" }
      ];
    } else if (mType.includes("robot")) {
      defaultOts = [
        { id: "OT-1047805", desc: "Ajuste de servomotor de giro de muñeca de brazo" },
        { id: "OT-1047890", desc: "Reemplazo de ventosas neumáticas de vacío en gripper" }
      ];
      defaultAvisos = [
        { id: "AV-4003050", desc: "Fuga de aire en manguera de alimentación principal" },
        { id: "AV-4003099", desc: "Juego mecánico excesivo registrado en eje rotativo 3" }
      ];
      defaultSpares = [
        { name: "Ventosa de Vacío Silicona 50mm", sap: "SAP-3004512" },
        { name: "Electroválvula SMC de Vacío Proporcional", sap: "SAP-3008910" }
      ];
    } else {
      defaultOts = [
        { id: "OT-1048800", desc: "Mantenimiento preventivo general y limpieza de sensores" }
      ];
      defaultAvisos = [
        { id: "AV-4004010", desc: "Parpadeo intermitente registrado en baliza de estado" }
      ];
      defaultSpares = [
        { name: "Relé de Seguridad Pilz PNOZ Multi", sap: "SAP-4005812" },
        { name: "Fuente de Poder Siemens 24VDC 10A", sap: "SAP-4009811" }
      ];
    }
    
    mData = { ots: defaultOts, avisos: defaultAvisos, spares: defaultSpares };
    setHandoverVal("machineMaintenance", `maintenance_data_${machine.id}`, mData);
  }

  // Populate drawer inner structures with Sticky Tab Header + Bodies
  drawer.innerHTML = `
    <div class="drawer-header">
      <h4>Detalle de Equipo</h4>
      <button class="close-drawer-btn" id="close-drawer-btn"><i class="fa-solid fa-xmark"></i></button>
    </div>
    
    <!-- Tab Controls in the Drawer -->
    <div class="drawer-tabs">
      <button class="drawer-tab-btn active" data-tab="tab-operacion"><i class="fa-solid fa-gauge-high"></i> Operación</button>
      <button class="drawer-tab-btn" data-tab="tab-mantenimiento"><i class="fa-solid fa-screwdriver-wrench"></i> OTs / Avisos</button>
      <button class="drawer-tab-btn" data-tab="tab-repuestos"><i class="fa-solid fa-box-archive"></i> Repuestos (${mData.spares.length})</button>
    </div>

    <div class="drawer-body">
      <!-- Tab 1: Operacion -->
      <div class="drawer-tab-content active" id="tab-operacion">
        <div class="detail-item-header">
          <h3>${machine.name}</h3>
          <span class="detail-tag">${machine.type}</span>
        </div>

        <!-- Radial Uptime Indicator -->
        <div class="efficiency-ring-container">
          <div class="radial-progress">
            <svg>
              <circle class="radial-bg" cx="60" cy="60" r="${radius}"></circle>
              <circle class="radial-fill" cx="60" cy="60" r="${radius}" 
                      style="stroke-dasharray: ${circumference}; stroke-dashoffset: ${offset}; stroke: ${machine.efficiency < 85 ? 'var(--status-stopped)' : 'var(--status-running)'}"></circle>
            </svg>
            <span class="radial-text">${machine.efficiency}%</span>
          </div>
          <span style="font-size: 13px; font-weight: 600; color: var(--text-muted);">Porcentaje de Funcionamiento</span>
        </div>

        <div class="detail-stats-grid">
          <div class="detail-stat-box">
            <span class="detail-stat-label">Estado</span>
            <span class="detail-stat-val ${machine.status.toLowerCase()}">${machine.status === 'Running' ? 'Activo' : 'Detenido'}</span>
          </div>
          <div class="detail-stat-box">
            <span class="detail-stat-label">T. Detenido</span>
            <span class="detail-stat-val" style="color: ${machine.status === 'Stopped' ? 'var(--status-stopped)' : 'var(--text-muted)'}">${machine.stoppedTime}</span>
          </div>
        </div>

        <div class="detail-tech-info">
          <div class="info-row">
            <span class="info-label">Ubicación Técnica:</span>
            <span class="info-val" style="font-family: monospace;">${machine.id}</span>
          </div>
          <div class="info-row">
            <span class="info-label">Último Suceso:</span>
            <span class="info-val">${machine.lastFailure === 'Ninguna' ? 'Operación OK' : 'Falla'}</span>
          </div>
        </div>

        <!-- Detalle de Falla Independiente -->
        ${failureHTML}

        <!-- Press Robot State Uptime Distribution Chart -->
        ${(machine.type.toLowerCase().includes("prensa") || (machine.name && machine.name.toLowerCase().includes("press robot"))) ? `
          <div class="drawer-falla-section" style="margin-bottom: 24px;">
            <h5><i class="fa-solid fa-chart-pie"></i> Distribución de Estados (24h)</h5>
            <div class="pie-chart-wrapper" style="height: 180px; position: relative;">
              <canvas id="drawerRobotKPIChart"></canvas>
            </div>
            <div class="robot-legend-grid-drawer" id="drawer-robot-legend-grid">
              <!-- Populated dynamically -->
            </div>
          </div>
        ` : ''}

        <!-- Historial Timeline -->
        <div class="drawer-falla-section">
          <h5><i class="fa-solid fa-clock-rotate-left"></i> Bitácora de Eventos (Turno)</h5>
          <div class="timeline-compact">
            ${timelineHTML}
          </div>
        </div>
      </div>

      <!-- Tab 2: Mantenimiento (SAP) -->
      <div class="drawer-tab-content" id="tab-mantenimiento">
        <div class="detail-item-header">
          <h3>Órdenes e Indicadores SAP</h3>
          <p style="font-size: 12px; color: var(--text-muted);">Edita, agrega o elimina las órdenes directo del piso</p>
        </div>

        <!-- Active OTs Section -->
        <div class="drawer-falla-section" style="margin-bottom: 24px;">
          <div class="drawer-section-header">
            <h5><i class="fa-solid fa-file-signature"></i> Órdenes de Trabajo (OT)</h5>
            <button class="btn-add-item" onclick="addMaintenanceItem('${machine.id}', 'ots')">
              <i class="fa-solid fa-plus"></i> Agregar OT
            </button>
          </div>
          <div class="maintenance-list" id="drawer-ots-list">
            ${mData.ots.map((ot, idx) => `
              <div class="editable-list-item">
                <button class="item-delete-btn" onclick="deleteMaintenanceItem('${machine.id}', 'ots', ${idx})">
                  <i class="fa-solid fa-trash-can"></i>
                </button>
                <div class="editable-field-title editable-field" contenteditable="true" 
                     onblur="updateMaintenanceItem('${machine.id}', 'ots', ${idx}, 'id', this.innerText)"
                     onkeydown="preventEnterBlur(event)">${ot.id}</div>
                <div class="editable-field-desc editable-field" contenteditable="true" 
                     onblur="updateMaintenanceItem('${machine.id}', 'ots', ${idx}, 'desc', this.innerText)"
                     onkeydown="preventEnterBlur(event)">${ot.desc}</div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Active SAP Notices Section -->
        <div class="drawer-falla-section">
          <div class="drawer-section-header">
            <h5><i class="fa-solid fa-bell"></i> Avisos de Mantenimiento</h5>
            <button class="btn-add-item" onclick="addMaintenanceItem('${machine.id}', 'avisos')">
              <i class="fa-solid fa-plus"></i> Agregar Aviso
            </button>
          </div>
          <div class="maintenance-list" id="drawer-avisos-list">
            ${mData.avisos.map((av, idx) => `
              <div class="editable-list-item">
                <button class="item-delete-btn" onclick="deleteMaintenanceItem('${machine.id}', 'avisos', ${idx})">
                  <i class="fa-solid fa-trash-can"></i>
                </button>
                <div class="editable-field-title editable-field" contenteditable="true" 
                     onblur="updateMaintenanceItem('${machine.id}', 'avisos', ${idx}, 'id', this.innerText)"
                     onkeydown="preventEnterBlur(event)">${av.id}</div>
                <div class="editable-field-desc editable-field" contenteditable="true" 
                     onblur="updateMaintenanceItem('${machine.id}', 'avisos', ${idx}, 'desc', this.innerText)"
                     onkeydown="preventEnterBlur(event)">${av.desc}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- Tab 3: Repuestos Sin Stock (0) -->
      <div class="drawer-tab-content" id="tab-repuestos">
        <div class="detail-item-header">
          <h3>Repuestos en Stock Cero</h3>
          <p style="font-size: 12px; color: var(--text-muted);">Materiales críticos sin disponibilidad en almacén</p>
        </div>

        <div class="spares-warning-box" style="margin-bottom: 16px;">
          <i class="fa-solid fa-circle-exclamation"></i>
          <div>
            <strong>ALERTA DE REPUESTOS</strong>
            <span>Hay repuestos críticos en stock cero que restringen la velocidad de reparación en caso de falla.</span>
          </div>
        </div>

        <div class="drawer-falla-section">
          <div class="drawer-section-header">
            <h5><i class="fa-solid fa-box-archive"></i> Lista de Repuestos Críticos</h5>
            <button class="btn-add-item" onclick="addMaintenanceItem('${machine.id}', 'spares')">
              <i class="fa-solid fa-plus"></i> Agregar Repuesto
            </button>
          </div>
          <div class="maintenance-list" id="drawer-spares-list">
            ${mData.spares.map((spare, idx) => `
              <div class="editable-list-item" style="border-left: 3px solid var(--status-stopped)">
                <button class="item-delete-btn" onclick="deleteMaintenanceItem('${machine.id}', 'spares', ${idx})">
                  <i class="fa-solid fa-trash-can"></i>
                </button>
                <div class="editable-field-title editable-field" contenteditable="true" 
                     onblur="updateMaintenanceItem('${machine.id}', 'spares', ${idx}, 'name', this.innerText)"
                     onkeydown="preventEnterBlur(event)">${spare.name}</div>
                <div class="editable-field-desc editable-field" contenteditable="true" 
                     onblur="updateMaintenanceItem('${machine.id}', 'spares', ${idx}, 'sap', this.innerText)"
                     onkeydown="preventEnterBlur(event)">${spare.sap}</div>
                <div class="maint-badge stopped" style="margin-top: 6px; display: inline-block; font-size: 10px; padding: 2px 6px;">STOCK: 0</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  // Attach tab controls clicking listeners
  const tabBtns = drawer.querySelectorAll(".drawer-tab-btn");
  tabBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      tabBtns.forEach(b => b.classList.remove("active"));
      drawer.querySelectorAll(".drawer-tab-content").forEach(c => c.classList.remove("active"));

      btn.classList.add("active");
      const targetId = btn.getAttribute("data-tab");
      drawer.querySelector(`#${targetId}`).classList.add("active");
    });
  });

  // Attach close button click listener
  drawer.querySelector("#close-drawer-btn").addEventListener("click", closeDrawer);

  if (machine.type.toLowerCase().includes("prensa") || (machine.name && machine.name.toLowerCase().includes("press robot"))) {
    setTimeout(() => {
      renderDrawerRobotChart(machine);
    }, 50);
  }
}

let drawerRobotChart = null;

// Close drawer panel
function closeDrawer() {
  document.getElementById("details-drawer").classList.add("collapsed");
  document.querySelectorAll(".machine-card").forEach(c => c.classList.remove("selected"));
  selectedMachine = null;
  if (drawerRobotChart) {
    drawerRobotChart.destroy();
    drawerRobotChart = null;
  }
}

// Helper to calculate or fetch state distribution dynamically
function getMachineStateDistribution(machine) {
  if (!machine) return { idle: 20, downtime: 0, cortinas: 0, prensa: 0, despachando: 80 };
  
  if (machine.stateDistribution) {
    return machine.stateDistribution;
  }

  // Calculate based on efficiency
  const eff = machine.efficiency || 95.0;
  const downtime = parseFloat((100.0 - eff).toFixed(1));
  
  // Custom defaults based on category
  let idle = 12.0;
  let cortinas = 1.0;
  let prensa = 2.0;
  
  const mType = (machine.type || "").toLowerCase();
  const mName = (machine.name || "").toLowerCase();
  
  if (mType.includes("crane") || mType.includes("grúa")) {
    idle = 15.0;
    cortinas = 0.5;
    prensa = 0.0; // Cranes don't have press time
  } else if (mName.includes("load") || mName.includes("unload") || mType.includes("carga") || mType.includes("descarga")) {
    idle = 10.0;
    cortinas = 2.0;
    prensa = 0.0; // Load/unload robots don't have press time
  }

  // Ensure efficiency can support these metrics
  let despachando = parseFloat((eff - idle - cortinas - prensa).toFixed(1));
  if (despachando < 0) {
    despachando = 0.0;
    idle = parseFloat((eff * 0.7).toFixed(1));
    cortinas = parseFloat((eff * 0.1).toFixed(1));
    prensa = parseFloat((eff * 0.2).toFixed(1));
  }

  return {
    idle: idle,
    downtime: downtime,
    cortinas: cortinas,
    prensa: prensa,
    despachando: despachando
  };
}

// Function to populate the chart dropdown select with only press robots and a total option
function populateRobotChartSelector() {
  const select = document.getElementById("robot-chart-select");
  if (!select) return;

  // Filter machines that are Press Robots (Robots de Prensa)
  const pressRobots = machinesData.filter(m => m && m.type && (m.type.toLowerCase().includes("prensa") || (m.name && m.name.toLowerCase().includes("press robot"))));

  let html = "";
  
  // Total Option first
  html += `<option value="total">TODOS LOS ROBOTS (TOTAL)</option>`;
  
  // Individual Press Robot Options
  pressRobots.forEach(m => {
    if (m && m.id && m.name) {
      // Default to 600B selected initially
      const selected = m.id === "L504-600B" ? "selected" : "";
      html += `<option value="${m.id}" ${selected}>${m.name}</option>`;
    }
  });

  select.innerHTML = html;
}

// Function to calculate average press robot metrics
function getAveragePressRobotsDistribution() {
  const pressRobots = machinesData.filter(m => m && m.type && (m.type.toLowerCase().includes("prensa") || (m.name && m.name.toLowerCase().includes("press robot"))));
  const count = pressRobots.length;
  if (count === 0) {
    return { idle: 0, downtime: 0, cortinas: 0, prensa: 0, despachando: 0 };
  }
  
  let totalIdle = 0;
  let totalDowntime = 0;
  let totalCortinas = 0;
  let totalPrensa = 0;
  let totalDespachando = 0;
  
  pressRobots.forEach(m => {
    const dist = getMachineStateDistribution(m);
    totalIdle += dist.idle;
    totalDowntime += dist.downtime;
    totalCortinas += dist.cortinas;
    totalPrensa += dist.prensa;
    totalDespachando += dist.despachando;
  });
  
  return {
    idle: parseFloat((totalIdle / count).toFixed(1)),
    downtime: parseFloat((totalDowntime / count).toFixed(1)),
    cortinas: parseFloat((totalCortinas / count).toFixed(1)),
    prensa: parseFloat((totalPrensa / count).toFixed(1)),
    despachando: parseFloat((totalDespachando / count).toFixed(1))
  };
}

// Function to update the main dashboard press robot state chart
function updateRobotChart(machineId) {
  console.log("updateRobotChart llamada para:", machineId);
  
  let dist;
  if (machineId === "total") {
    dist = getAveragePressRobotsDistribution();
    console.log("Distribución promedio de todos los robots de prensa:", dist);
  } else {
    const machine = machinesData.find(m => m.id === machineId);
    if (!machine) {
      console.warn("No se encontró la máquina con ID:", machineId);
      return;
    }
    dist = getMachineStateDistribution(machine);
    console.log("Distribución de estados obtenida para", machine.name, ":", dist);
  }

  const labels = ['IDLE', 'Downtime', 'Cortinas', 'Prensa', 'Despachando'];
  const dataVals = [dist.idle, dist.downtime, dist.cortinas, dist.prensa, dist.despachando];
  const bgColors = ['#eab308', '#ef4444', '#06b6d4', '#b45309', '#10b981'];

  // Update Legend HTML
  const legendContainer = document.getElementById("robot-legend-grid");
  if (legendContainer) {
    legendContainer.innerHTML = labels.map((label, idx) => {
      let colorClass = "";
      if (label === 'IDLE') colorClass = "color-idle";
      else if (label === 'Downtime') colorClass = "color-downtime";
      else if (label === 'Cortinas') colorClass = "color-cortinas";
      else if (label === 'Prensa') colorClass = "color-prensa";
      else if (label === 'Despachando') colorClass = "color-despachando";

      return `
        <div class="robot-legend-item">
          <span class="robot-legend-color ${colorClass}"></span>
          <span class="robot-legend-label">${label}</span>
          <span class="robot-legend-value">${dataVals[idx].toFixed(1)}%</span>
        </div>
      `;
    }).join('');
  }

  // Update Chart
  const ctx = document.getElementById('robotKPIChart');
  if (!ctx) return;

  // Fallback visual en puro HTML/CSS si no hay conexión para descargar Chart.js desde CDN
  if (typeof Chart === 'undefined') {
    console.warn("Chart.js no está cargado. Utilizando visualización de barra de progreso CSS.");
    const wrapper = document.querySelector('.chart-card .pie-chart-wrapper');
    if (wrapper) {
      wrapper.innerHTML = `
        <div style="width: 100%; padding: 20px 10px;">
          <h5 style="font-size: 13px; color: var(--text-muted); margin-bottom: 12px; text-transform: uppercase; letter-spacing: 0.5px; text-align: center;">Visualización (Offline Fallback)</h5>
          <div style="display: flex; height: 26px; width: 100%; border-radius: 6px; overflow: hidden; background-color: rgba(255, 255, 255, 0.05); border: 1px solid var(--border-color); margin-bottom: 20px; box-shadow: inset 0 2px 4px rgba(0,0,0,0.3);">
            <div style="width: ${dist.idle}%; background-color: #eab308; height: 100%;"></div>
            <div style="width: ${dist.downtime}%; background-color: #ef4444; height: 100%;"></div>
            <div style="width: ${dist.cortinas}%; background-color: #06b6d4; height: 100%;"></div>
            <div style="width: ${dist.prensa}%; background-color: #b45309; height: 100%;"></div>
            <div style="width: ${dist.despachando}%; background-color: #10b981; height: 100%;"></div>
          </div>
          <p style="font-size: 11px; color: var(--text-muted); text-align: center; font-style: italic; line-height: 1.4;">
            <i class="fa-solid fa-wifi-slash"></i> Visualización offline activa. No se pudo cargar Chart.js desde la CDN (jsdelivr).
          </p>
        </div>
      `;
    }
    return;
  }

  // Si Chart está disponible, limpiar el HTML por si se dibujó el fallback previamente
  const wrapper = document.querySelector('.chart-card .pie-chart-wrapper');
  if (wrapper && (wrapper.querySelector('.stacked-bar-segment') || wrapper.innerHTML.includes('Offline Fallback'))) {
    wrapper.innerHTML = `<canvas id="robotKPIChart"></canvas>`;
  }

  try {
    const canvasElement = document.getElementById('robotKPIChart');
    if (!canvasElement) return;

    if (robotKPIChart) {
      robotKPIChart.data.datasets[0].data = dataVals;
      robotKPIChart.update();
    } else {
      robotKPIChart = new Chart(canvasElement.getContext('2d'), {
        type: 'doughnut',
        data: {
          labels: labels,
          datasets: [{
            data: dataVals,
            backgroundColor: bgColors,
            borderWidth: 1,
            borderColor: 'rgba(43, 58, 97, 0.4)'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              display: false
            },
            tooltip: {
              callbacks: {
                label: function(context) {
                  return ` ${context.label}: ${context.raw.toFixed(1)}%`;
                }
              }
            }
          },
          cutout: '70%'
        }
      });
    }
  } catch (err) {
    console.error("Error al renderizar gráfico Chart.js:", err);
  }
}

// Function to render the state distribution chart inside the details drawer
function renderDrawerRobotChart(machine) {
  const dist = getMachineStateDistribution(machine);
  const labels = ['IDLE', 'Downtime', 'Cortinas', 'Prensa', 'Despachando'];
  const dataVals = [dist.idle, dist.downtime, dist.cortinas, dist.prensa, dist.despachando];
  const bgColors = ['#eab308', '#ef4444', '#06b6d4', '#b45309', '#10b981'];

  // Update drawer legend
  const legendContainer = document.getElementById("drawer-robot-legend-grid");
  if (legendContainer) {
    legendContainer.innerHTML = labels.map((label, idx) => {
      let colorClass = "";
      if (label === 'IDLE') colorClass = "color-idle";
      else if (label === 'Downtime') colorClass = "color-downtime";
      else if (label === 'Cortinas') colorClass = "color-cortinas";
      else if (label === 'Prensa') colorClass = "color-prensa";
      else if (label === 'Despachando') colorClass = "color-despachando";

      return `
        <div class="robot-legend-item-drawer">
          <span class="robot-legend-color-drawer ${colorClass}"></span>
          <div>
            <span class="robot-legend-label-drawer">${label}</span>
            <span class="robot-legend-value-drawer">${dataVals[idx].toFixed(1)}%</span>
          </div>
        </div>
      `;
    }).join('');
  }

  const ctx = document.getElementById('drawerRobotKPIChart');
  if (!ctx) return;

  // Fallback visual en puro HTML/CSS si no hay conexión para descargar Chart.js desde CDN
  if (typeof Chart === 'undefined') {
    const wrapper = document.querySelector('#details-drawer .pie-chart-wrapper');
    if (wrapper) {
      wrapper.innerHTML = `
        <div style="width: 100%; padding: 10px 0;">
          <div style="display: flex; height: 20px; width: 100%; border-radius: 4px; overflow: hidden; background-color: rgba(255, 255, 255, 0.05); border: 1px solid var(--border-color); margin-bottom: 12px; box-shadow: inset 0 1px 3px rgba(0,0,0,0.3);">
            <div style="width: ${dist.idle}%; background-color: #eab308; height: 100%;"></div>
            <div style="width: ${dist.downtime}%; background-color: #ef4444; height: 100%;"></div>
            <div style="width: ${dist.cortinas}%; background-color: #06b6d4; height: 100%;"></div>
            <div style="width: ${dist.prensa}%; background-color: #b45309; height: 100%;"></div>
            <div style="width: ${dist.despachando}%; background-color: #10b981; height: 100%;"></div>
          </div>
        </div>
      `;
    }
    return;
  }

  if (drawerRobotChart) {
    drawerRobotChart.destroy();
  }

  drawerRobotChart = new Chart(ctx.getContext('2d'), {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{
        data: dataVals,
        backgroundColor: bgColors,
        borderWidth: 1,
        borderColor: 'rgba(43, 58, 97, 0.4)'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          callbacks: {
            label: function(context) {
              return ` ${context.label}: ${context.raw.toFixed(1)}%`;
            }
          }
        }
      },
      cutout: '70%'
    }
  });
}

// ==========================================================================
// Dynamic Maintenance Interaction functions (Globally accessible)
// ==========================================================================

window.updateMaintenanceItem = function(machineId, category, index, field, value) {
  let mData = getHandoverVal("machineMaintenance", `maintenance_data_${machineId}`, null);
  if (mData && mData[category] && mData[category][index]) {
    mData[category][index][field] = value.trim();
    setHandoverVal("machineMaintenance", `maintenance_data_${machineId}`, mData);
    console.log(`Updated ${category}[${index}].${field} = ${value}`);
    updateDrawerSparesCountBadge(machineId);
  }
};

window.preventEnterBlur = function(e) {
  if (e.key === "Enter") {
    e.preventDefault();
    e.target.blur();
  }
};

window.addMaintenanceItem = function(machineId, category) {
  let mData = getHandoverVal("machineMaintenance", `maintenance_data_${machineId}`, null);
  if (!mData) return;
  
  if (category === "ots") {
    mData.ots.push({ id: "OT-10" + Math.floor(10000 + Math.random() * 90000), desc: "Nueva orden ingresada desde el piso" });
  } else if (category === "avisos") {
    mData.avisos.push({ id: "AV-40" + Math.floor(10000 + Math.random() * 90000), desc: "Aviso de mantenimiento reportado" });
  } else if (category === "spares") {
    mData.spares.push({ name: "Nuevo Repuesto Crítico", sap: "SAP-INGRESAR" });
  }
  
  setHandoverVal("machineMaintenance", `maintenance_data_${machineId}`, mData);
  
  // Re-render the active drawer
  const cardElement = document.querySelector(`.machine-card[data-id="${machineId}"]`);
  const machine = machinesData.find(m => m.id === machineId);
  if (machine && cardElement) {
    handleMachineSelection(machine, cardElement);
  }
  
  // Keep the correct tab active
  let tabId = "tab-operacion";
  if (category === "ots" || category === "avisos") tabId = "tab-mantenimiento";
  else if (category === "spares") tabId = "tab-repuestos";
  
  switchDrawerTab(tabId);
};

window.deleteMaintenanceItem = function(machineId, category, index) {
  let mData = getHandoverVal("machineMaintenance", `maintenance_data_${machineId}`, null);
  if (!mData || !mData[category]) return;
  
  mData[category].splice(index, 1);
  setHandoverVal("machineMaintenance", `maintenance_data_${machineId}`, mData);
  
  // Re-render
  const cardElement = document.querySelector(`.machine-card[data-id="${machineId}"]`);
  const machine = machinesData.find(m => m.id === machineId);
  if (machine && cardElement) {
    handleMachineSelection(machine, cardElement);
  }
  
  let tabId = "tab-operacion";
  if (category === "ots" || category === "avisos") tabId = "tab-mantenimiento";
  else if (category === "spares") tabId = "tab-repuestos";
  
  switchDrawerTab(tabId);
};

function updateDrawerSparesCountBadge(machineId) {
  let mData = getHandoverVal("machineMaintenance", `maintenance_data_${machineId}`, null);
  if (mData) {
    const sparesCount = mData.spares.length;
    const sparesTabBtn = document.querySelector(`.drawer-tab-btn[data-tab="tab-repuestos"]`);
    if (sparesTabBtn) {
      sparesTabBtn.innerHTML = `<i class="fa-solid fa-box-archive"></i> Repuestos (${sparesCount})`;
    }
  }
}

function switchDrawerTab(tabId) {
  document.querySelectorAll(".drawer-tab-btn").forEach(btn => {
    if (btn.dataset.tab === tabId) btn.classList.add("active");
    else btn.classList.remove("active");
  });
  document.querySelectorAll(".drawer-tab-content").forEach(content => {
    if (content.id === tabId) content.classList.add("active");
    else content.classList.remove("active");
  });
}

// ==========================================================================
// Spare Parts Navigation & Rendering Logic (Mezzanina & UBT/NBS-90)
// ==========================================================================

let activeMezzaninaCategory = '';
let activeUbtNbsSystem = 'ubt_cc';
let activeSubFilter = 'all';

function initViewNavigation() {
  const menuItems = document.querySelectorAll(".sidebar-menu .menu-item");
  menuItems.forEach(item => {
    item.addEventListener("click", (e) => {
      e.preventDefault();
      
      const targetView = item.getAttribute("data-view");
      if (!targetView) return;
      
      menuItems.forEach(m => m.classList.remove("active"));
      item.classList.add("active");
      
      document.querySelectorAll(".view-panel").forEach(panel => {
        panel.classList.remove("active");
      });
      const activePanel = document.getElementById(targetView);
      if (activePanel) {
        activePanel.classList.add("active");
      }
      
      if (targetView === 'mezzanina-view') {
        renderMezzaninaView();
      } else if (targetView === 'ubt-nbs-view') {
        renderUbtNbsView();
      }
    });
  });
}

function renderMezzaninaView() {
  if (!window.sparePartsData || !window.sparePartsData.mezzanina) {
    console.warn("No sparePartsData loaded.");
    return;
  }
  
  const mezzaninaData = window.sparePartsData.mezzanina;
  const categories = Object.keys(mezzaninaData);
  
  if (!activeMezzaninaCategory || !categories.includes(activeMezzaninaCategory)) {
    activeMezzaninaCategory = categories[0];
  }
  
  const tabsContainer = document.getElementById("mezzanina-tabs");
  if (tabsContainer) {
    tabsContainer.innerHTML = categories.map(cat => {
      const iconClass = getCategoryIcon(cat);
      const activeClass = cat === activeMezzaninaCategory ? 'active' : '';
      return `
        <button class="category-tab ${activeClass}" data-cat="${cat}">
          <i class="${iconClass}"></i>
          <span>${cat}</span>
        </button>
      `;
    }).join('');
    
    tabsContainer.querySelectorAll(".category-tab").forEach(tab => {
      tab.addEventListener("click", () => {
        tabsContainer.querySelectorAll(".category-tab").forEach(t => t.classList.remove("active"));
        tab.classList.add("active");
        activeMezzaninaCategory = tab.getAttribute("data-cat");
        populateMezzaninaTable();
      });
    });
  }
  
  populateMezzaninaTable();
  
  const searchInput = document.getElementById("mezzanina-search");
  if (searchInput && !searchInput.dataset.listenerAttached) {
    searchInput.addEventListener("input", populateMezzaninaTable);
    searchInput.dataset.listenerAttached = "true";
  }
}

function getCategoryIcon(cat) {
  const c = cat.toLowerCase();
  if (c.includes("cable")) return "fa-solid fa-plug";
  if (c.includes("sensor")) return "fa-solid fa-eye";
  if (c.includes("reflect")) return "fa-solid fa-circle-radiation";
  if (c.includes("plc")) return "fa-solid fa-microchip";
  if (c.includes("utilizado") || c.includes("comun")) return "fa-solid fa-fire";
  return "fa-solid fa-box";
}

def_qty_class = (q) => {
  try {
    const val = parseFloat(q);
    return isNaN(val) || val <= 0 ? 'alert' : 'inbound';
  } catch (e) {
    return 'alert';
  }
}

function populateMezzaninaTable() {
  const tbody = document.getElementById("mezzanina-table-body");
  const searchVal = document.getElementById("mezzanina-search").value.toLowerCase();
  
  if (!tbody || !window.sparePartsData || !window.sparePartsData.mezzanina) return;
  
  const items = window.sparePartsData.mezzanina[activeMezzaninaCategory] || [];
  
  const filtered = items.filter(item => {
    return (item.nombre && item.nombre.toLowerCase().includes(searchVal)) ||
           (item.descripcion && item.descripcion.toLowerCase().includes(searchVal)) ||
           (item.codigo && item.codigo.toLowerCase().includes(searchVal));
  });
  
  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" style="text-align: center; padding: 30px; color: var(--text-muted);">
          No se encontraron repuestos en esta categoría para la búsqueda "${searchVal}".
        </td>
      </tr>
    `;
    return;
  }
  
  tbody.innerHTML = filtered.map(item => {
    let stockBadge = '';
    if (isValidCcCode(item.codigo)) {
      const stockVal = item.cantidad !== undefined ? item.cantidad : '0';
      const badgeClass = getStockBadgeClass(stockVal);
      stockBadge = `<span class="rate-badge ${badgeClass}" style="font-size: 13px; padding: 4px 10px;">${stockVal}</span>`;
    } else {
      stockBadge = `<span style="color: var(--text-muted); font-weight: 600;">-</span>`;
    }
    return `
      <tr>
        <td style="font-weight: 700; color: var(--text-main);">${item.nombre}</td>
        <td>${item.descripcion}</td>
        <td><span class="sap-code-cell" style="font-family: monospace;">${item.codigo || 'S/Cod'}</span></td>
        <td>${stockBadge}</td>
      </tr>
    `;
  }).join('');
}

function renderUbtNbsView() {
  const tabsContainer = document.getElementById("ubt-nbs-tabs");
  if (tabsContainer && !tabsContainer.dataset.listenerAttached) {
    tabsContainer.querySelectorAll(".category-tab").forEach(tab => {
      tab.addEventListener("click", () => {
        tabsContainer.querySelectorAll(".category-tab").forEach(t => t.classList.remove("active"));
        tab.classList.add("active");
        activeUbtNbsSystem = tab.getAttribute("data-system");
        
        // Reset sub-filter to 'all' on system switch
        activeSubFilter = 'all';
        const subtabsContainer = document.getElementById("ubt-nbs-subtabs");
        if (subtabsContainer) {
          subtabsContainer.querySelectorAll(".sub-tab").forEach(st => {
            if (st.getAttribute("data-sub") === 'all') st.classList.add("active");
            else st.classList.remove("active");
          });
        }
        
        populateUbtNbsData();
      });
    });
    tabsContainer.dataset.listenerAttached = "true";
  }

  // Initialize sub-tabs event listener for CC01, CC02, CC03
  const subtabsContainer = document.getElementById("ubt-nbs-subtabs");
  if (subtabsContainer && !subtabsContainer.dataset.listenerAttached) {
    subtabsContainer.querySelectorAll(".sub-tab").forEach(subtab => {
      subtab.addEventListener("click", () => {
        subtabsContainer.querySelectorAll(".sub-tab").forEach(st => st.classList.remove("active"));
        subtab.classList.add("active");
        activeSubFilter = subtab.getAttribute("data-sub");
        populateUbtNbsData();
      });
    });
    subtabsContainer.dataset.listenerAttached = "true";
  }
  
  const searchInput = document.getElementById("ubt-nbs-search");
  if (searchInput && !searchInput.dataset.listenerAttached) {
    searchInput.addEventListener("input", populateUbtNbsData);
    searchInput.dataset.listenerAttached = "true";
  }

  const regSearchInput = document.getElementById("conveyor-reg-search");
  if (regSearchInput && !regSearchInput.dataset.listenerAttached) {
    regSearchInput.addEventListener("input", populateUbtNbsData);
    regSearchInput.dataset.listenerAttached = "true";
  }

  // Setup modal cancel/close and submit button listeners
  const closeBtn = document.getElementById("close-edit-modal-btn");
  if (closeBtn && !closeBtn.dataset.listenerAttached) {
    closeBtn.addEventListener("click", closeUbtNbsEditModal);
    closeBtn.dataset.listenerAttached = "true";
  }
  
  const cancelBtn = document.getElementById("cancel-edit-modal-btn");
  if (cancelBtn && !cancelBtn.dataset.listenerAttached) {
    cancelBtn.addEventListener("click", closeUbtNbsEditModal);
    cancelBtn.dataset.listenerAttached = "true";
  }

  const editForm = document.getElementById("ubt-nbs-edit-form");
  if (editForm && !editForm.dataset.listenerAttached) {
    editForm.addEventListener("submit", handleUbtNbsEditSubmit);
    editForm.dataset.listenerAttached = "true";
  }
  
  populateUbtNbsData();
}

function populateUbtNbsData() {
  if (!window.sparePartsData || !window.sparePartsData.ubt || !window.sparePartsData.nbs) {
    console.warn("Spare parts data not loaded.");
    return;
  }
  
  const searchVal = document.getElementById("ubt-nbs-search").value.toLowerCase();
  const regSearchInput = document.getElementById("conveyor-reg-search");
  const regSearchVal = regSearchInput ? regSearchInput.value.toLowerCase() : "";
  const regThead = document.getElementById("ubt-nbs-reg-thead");
  const regTbody = document.getElementById("ubt-nbs-reg-tbody");
  const sparesTbody = document.getElementById("ubt-nbs-spares-tbody");
  
  if (!regThead || !regTbody || !sparesTbody) return;
  
  let registryData = [];
  let sparesData = [];
  let systemType = activeUbtNbsSystem;
  
  if (systemType === 'ubt_cc') {
    registryData = window.sparePartsData.ubt.registry_cc || [];
    sparesData = window.sparePartsData.ubt.spares_cc || [];
  } else if (systemType === 'ubt_crane') {
    registryData = window.sparePartsData.ubt.registry_crane || [];
    sparesData = window.sparePartsData.ubt.spares_crane || [];
  } else if (systemType === 'nbs90') {
    registryData = window.sparePartsData.nbs.registry || [];
    sparesData = window.sparePartsData.nbs.spares || [];
  }

  // Show/Hide sub-tabs container depending on main system tab
  const subtabsContainer = document.getElementById("ubt-nbs-subtabs");
  if (subtabsContainer) {
    subtabsContainer.style.display = (systemType === 'ubt_cc' || systemType === 'nbs90') ? 'flex' : 'none';
  }

  // Load user-edited modifications from shared handoverState
  registryData.forEach(row => {
    if (!row.ubicacion) return;
    const storedEdit = getHandoverVal("ubtNbsEdits", `ubt_nbs_edit_${systemType}_${row.ubicacion}`, null);
    if (storedEdit) {
      try {
        const editObj = JSON.parse(storedEdit);
        row.aviso = editObj.aviso;
        row.estado = editObj.estado;
        row.comentario = editObj.comentario;
        row.last_pm = editObj.last_pm;
        
        // Recalculate days_without_pm dynamically if last_pm date was updated
        if (editObj.last_pm && editObj.last_pm !== '-') {
          const lastPmDate = new Date(editObj.last_pm + "T00:00:00");
          const today = new Date();
          today.setHours(0,0,0,0);
          lastPmDate.setHours(0,0,0,0);
          
          const diffTime = today - lastPmDate;
          const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
          row.days_without_pm = diffDays >= 0 ? diffDays : 0;
        } else {
          row.days_without_pm = "";
        }
      } catch (e) {
        console.error("Error parsing edit storage for", row.ubicacion, e);
      }
    }
  });
  
  if (systemType === 'ubt_crane') {
    regThead.innerHTML = `
      <tr>
        <th>Máquina / Crane</th>
        <th>Ubicación</th>
        <th>Tipo Conveyor</th>
        <th>Aviso</th>
        <th>Estado PM</th>
        <th>Comentario</th>
        <th>Último Mantenimiento</th>
        <th>Días sin PM</th>
        <th style="text-align: center;">Acciones</th>
      </tr>
    `;
  } else {
    regThead.innerHTML = `
      <tr>
        <th>Conveyor</th>
        <th>Ubicación</th>
        <th>Aviso</th>
        <th>Estado PM</th>
        <th>Comentario</th>
        <th>Último Mantenimiento</th>
        <th>Días sin PM</th>
        <th style="text-align: center;">Acciones</th>
      </tr>
    `;
  }
  
  const filteredReg = registryData.filter(row => {
    // 1. Filter by dedicated conveyor search value
    const nameVal = systemType === 'ubt_crane' ? (row.maquina || '') : (row.conveyor || '');
    const textToSearch = nameVal + ' ' + (row.ubicacion || '') + ' ' + (row.comentario || '') + ' ' + (row.estado || '') + ' ' + (row.aviso || '');
    const matchesSearch = textToSearch.toLowerCase().includes(regSearchVal);

    // 2. Filter by sub-tab conveyor selection (CC01, CC02, CC03)
    let matchesSub = true;
    if (systemType !== 'ubt_crane' && activeSubFilter !== 'all') {
      matchesSub = (row.conveyor || '').trim().toUpperCase() === activeSubFilter.trim().toUpperCase();
    }
    
    return matchesSearch && matchesSub;
  });
  
  if (filteredReg.length === 0) {
    const totalCols = systemType === 'ubt_crane' ? 9 : 8;
    regTbody.innerHTML = `
      <tr>
        <td colspan="${totalCols}" style="text-align: center; padding: 30px; color: var(--text-muted);">
          No se encontraron registros de mantención para "${regSearchVal}".
        </td>
      </tr>
    `;
  } else {
    regTbody.innerHTML = filteredReg.map(row => {
      const isOk = (row.estado || '').toLowerCase() === 'ok';
      const isPend = (row.estado || '').toLowerCase().includes('pend') || (row.estado || '').toLowerCase().includes('crit');
      const badgeClass = isOk ? 'inbound' : (isPend ? 'alert' : 'outbound');
      
      const nameCol = systemType === 'ubt_crane' ? (row.maquina || '') : (row.conveyor || '');
      const typeCol = systemType === 'ubt_crane' ? (row.tipo || '-') : '';
      const avisoCol = row.aviso || '-';
      
      // Goodyear themed odd/even zebra row classes for Cranes
      let rowClass = '';
      if (systemType === 'ubt_crane') {
        let craneNum = null;
        if (row.maquina) {
          const match = row.maquina.match(/CRANE\s*(\d+)/i);
          if (match) craneNum = parseInt(match[1]);
        }
        if (!craneNum && row.ubicacion) {
          const match = row.ubicacion.match(/CR(\d+)/i);
          if (match) craneNum = parseInt(match[1]);
        }
        
        if (craneNum !== null) {
          if (craneNum % 2 !== 0) {
            rowClass = 'crane-odd-row'; // Odd cranes 1,3,5,7,9,11 (Navy Blue)
          } else {
            rowClass = 'crane-even-row'; // Even cranes 2,4,6,8,10 (Yellow)
          }
        }
      }
      
      const days = parseInt(row.days_without_pm);
      let daysDisplay = row.days_without_pm || '0';
      let daysStyle = 'color: var(--text-muted);';
      if (!isNaN(days)) {
        if (days > 45) {
          daysStyle = 'color: var(--status-stopped); font-weight: 700;';
        } else {
          daysStyle = 'color: var(--status-running); font-weight: 600;';
        }
      } else {
        daysDisplay = '-';
      }

      let columnsHtml = '';
      if (systemType === 'ubt_crane') {
        columnsHtml = `
          <td style="font-weight: 700; color: var(--text-main);">${nameCol}</td>
          <td>${row.ubicacion || '-'}</td>
          <td>${typeCol}</td>
          <td>${avisoCol}</td>
        `;
      } else {
        columnsHtml = `
          <td style="font-weight: 700; color: var(--text-main);">${nameCol}</td>
          <td>${row.ubicacion || '-'}</td>
          <td>${avisoCol}</td>
        `;
      }
      
      return `
        <tr class="${rowClass}">
          ${columnsHtml}
          <td>
            <span class="rate-badge ${badgeClass}" style="font-size: 11px; padding: 4px 8px;">
              ${row.estado || 'PENDIENTE'}
            </span>
          </td>
          <td style="font-size: 13px; max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${row.comentario || ''}">
            ${row.comentario || '-'}
          </td>
          <td style="font-size: 13px; font-family: monospace;">${row.last_pm || '-'}</td>
          <td>
            <span style="${daysStyle}">
              ${daysDisplay}
            </span>
          </td>
          <td style="text-align: center;">
            <button class="edit-btn" onclick="openUbtNbsEditModal('${systemType}', '${row.ubicacion}')" title="Editar registro">
              <i class="fa-solid fa-pen-to-square"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }
  
  const filteredSpares = sparesData.filter(spare => {
    const textToSearch = (spare.repuesto || '') + ' ' + (spare.codigo || '') + ' ' + (spare.comentario || '') + ' ' + (spare.mantenimiento || spare.maquina || '');
    return textToSearch.toLowerCase().includes(searchVal);
  });
  
  if (filteredSpares.length === 0) {
    sparesTbody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; padding: 30px; color: var(--text-muted);">
          No se encontraron repuestos para "${searchVal}".
        </td>
      </tr>
    `;
  } else {
    sparesTbody.innerHTML = filteredSpares.map(spare => {
      const category = spare.mantenimiento || spare.maquina || 'General';
      
      // Cant. Necesaria (Excel) - styled always green (running)
      const neededQty = spare.cantidad !== "" && spare.cantidad !== undefined ? spare.cantidad : '-';
      const neededBadge = neededQty !== '-' ? 
        `<span class="rate-badge running" style="font-size: 12px; padding: 3px 8px;">${neededQty}</span>` :
        `<span style="color: var(--text-muted); font-weight: 600;">-</span>`;
        
      // Stock Bodega (real-time MRO stock)
      let stockBadge = '<span style="color: var(--text-muted); font-weight: 600;">-</span>';
      if (isValidCcCode(spare.codigo)) {
        const stockVal = spare.stockBodega !== undefined ? spare.stockBodega : '0';
        const badgeClass = getStockBadgeClass(stockVal);
        stockBadge = `<span class="rate-badge ${badgeClass}" style="font-size: 12px; padding: 3px 8px;">${stockVal}</span>`;
      }
      
      return `
        <tr>
          <td style="font-size: 13px; color: var(--text-muted);">${category}</td>
          <td style="font-weight: 700; color: var(--text-main);">${spare.repuesto}</td>
          <td><span class="sap-code-cell" style="font-family: monospace;">${spare.codigo || 'S/Cod'}</span></td>
          <td>${neededBadge}</td>
          <td>${stockBadge}</td>
        </tr>
      `;
    }).join('');
  }
}

// ==========================================================================
// UBT / NBS-90 Registry Modal Editor Controls
// ==========================================================================

window.openUbtNbsEditModal = function(systemType, ubicacion) {
  const modal = document.getElementById("ubt-nbs-edit-modal");
  if (!modal) return;

  let registryData = [];
  if (systemType === 'ubt_cc') {
    registryData = window.sparePartsData.ubt.registry_cc || [];
  } else if (systemType === 'ubt_crane') {
    registryData = window.sparePartsData.ubt.registry_crane || [];
  } else if (systemType === 'nbs90') {
    registryData = window.sparePartsData.nbs.registry || [];
  }

  const row = registryData.find(r => r.ubicacion === ubicacion);
  if (!row) return;

  // Set hidden identity keys
  document.getElementById("edit-row-system").value = systemType;
  document.getElementById("edit-row-ubicacion").value = ubicacion;
  
  // Set labels and details
  const labelText = document.getElementById("edit-row-label-conveyor-text");
  if (labelText) {
    labelText.innerText = systemType === 'ubt_crane' ? 'Máquina / Crane' : 'Conveyor';
  }
  
  const conveyorName = systemType === 'ubt_crane' ? (row.maquina || 'Crane') : (row.conveyor || 'Conveyor');
  document.getElementById("edit-row-conveyor-name").value = conveyorName;
  document.getElementById("edit-row-ubicacion-display").value = ubicacion;

  // Fill in active parameters (load from localStorage dynamically if it was already saved in row)
  document.getElementById("edit-row-aviso").value = row.aviso && row.aviso !== '-' ? row.aviso : '';
  
  let estadoVal = 'PENDIENTE';
  const rowEstadoUpper = (row.estado || '').toUpperCase().trim();
  if (['OK', 'PENDIENTE', 'CRÍTICO', 'EN REVISIÓN'].includes(rowEstadoUpper)) {
    estadoVal = rowEstadoUpper;
  } else if (rowEstadoUpper.includes('PEND') || rowEstadoUpper.includes('CRIT')) {
    estadoVal = 'PENDIENTE';
  } else if (rowEstadoUpper.includes('OK')) {
    estadoVal = 'OK';
  }
  document.getElementById("edit-row-estado").value = estadoVal;
  
  document.getElementById("edit-row-comentario").value = row.comentario && row.comentario !== '-' ? row.comentario : '';
  
  let dateVal = '';
  if (row.last_pm && row.last_pm.match(/^\d{4}-\d{2}-\d{2}$/)) {
    dateVal = row.last_pm;
  }
  document.getElementById("edit-row-last-pm").value = dateVal;

  modal.classList.add("active");
};

window.closeUbtNbsEditModal = function() {
  const modal = document.getElementById("ubt-nbs-edit-modal");
  if (modal) {
    modal.classList.remove("active");
  }
};

function handleUbtNbsEditSubmit(e) {
  e.preventDefault();
  
  const systemType = document.getElementById("edit-row-system").value;
  const ubicacion = document.getElementById("edit-row-ubicacion").value;
  
  const aviso = document.getElementById("edit-row-aviso").value.trim();
  const estado = document.getElementById("edit-row-estado").value;
  const comentario = document.getElementById("edit-row-comentario").value.trim();
  const last_pm = document.getElementById("edit-row-last-pm").value;

  const editData = {
    aviso: aviso || '-',
    estado: estado,
    comentario: comentario || '-',
    last_pm: last_pm || '-'
  };

  setHandoverVal("ubtNbsEdits", `ubt_nbs_edit_${systemType}_${ubicacion}`, editData);
  
  // Re-populate and render the grid dynamically
  populateUbtNbsData();
  
  closeUbtNbsEditModal();
}

function isValidCcCode(code) {
  if (!code) return false;
  const c = code.trim().toUpperCase();
  return c.startsWith("CC");
}

function resolveStockForCode(code, stockMap) {
  if (!code) return '0';
  const cleanCode = code.trim().toUpperCase();
  if (cleanCode.includes('/')) {
    return cleanCode.split('/')
      .map(part => {
        const cleanPart = part.trim();
        return stockMap[cleanPart] !== undefined ? stockMap[cleanPart] : 0;
      })
      .join(' / ');
  }
  return stockMap[cleanCode] !== undefined ? stockMap[cleanCode] : 0;
}

function getStockBadgeClass(stockVal) {
  if (!stockVal) return 'alert';
  const valStr = String(stockVal);
  if (valStr.includes('/')) {
    const sum = valStr.split('/').reduce((a, b) => a + parseFloat(b) || 0, 0);
    return sum > 0 ? 'running' : 'alert';
  }
  const num = parseFloat(valStr);
  return isNaN(num) || num <= 0 ? 'alert' : 'running';
}

// Fetch and update MRO spare parts inventory in real-time
async function updateSparePartsInventory() {
  try {
    const res = await fetch('/api/spare-inventory');
    if (!res.ok) throw new Error("Spare inventory API response error");
    const inventory = await res.json();
    console.log("Cargado inventario de repuestos real de Bodega MRO:", inventory.length, "ítems");
    
    // Map of mat_number to stock quantity
    const stockMap = {};
    inventory.forEach(item => {
      if (item.mat_number) {
        const code = item.mat_number.trim().toUpperCase();
        stockMap[code] = parseInt(item.NewBatchStock) || 0;
      }
    });
    
    // Update Mezzanina quantities in sparePartsData
    if (window.sparePartsData && window.sparePartsData.mezzanina) {
      Object.keys(window.sparePartsData.mezzanina).forEach(cat => {
        window.sparePartsData.mezzanina[cat].forEach(item => {
          item.cantidad = resolveStockForCode(item.codigo, stockMap);
        });
      });
    }
    
    // Update UBT quantities
    if (window.sparePartsData && window.sparePartsData.ubt) {
      ["spares_cc", "spares_crane"].forEach(key => {
        if (window.sparePartsData.ubt[key]) {
          window.sparePartsData.ubt[key].forEach(item => {
            item.stockBodega = resolveStockForCode(item.codigo, stockMap);
          });
        }
      });
    }
    
    // Update NBS90 quantities
    if (window.sparePartsData && window.sparePartsData.nbs && window.sparePartsData.nbs.spares) {
      window.sparePartsData.nbs.spares.forEach(item => {
        item.stockBodega = resolveStockForCode(item.codigo, stockMap);
      });
    }
    
    console.log("Inventario de repuestos MRO mapeado e inyectado con éxito.");
    
    // Trigger re-render of active spare parts views if currently displayed
    const mezzView = document.getElementById("mezzanina-view");
    if (mezzView && mezzView.classList.contains("active")) {
      renderMezzaninaView();
    }
    const ubtView = document.getElementById("ubt-nbs-view");
    if (ubtView && ubtView.classList.contains("active")) {
      populateUbtNbsData();
    }
  } catch (err) {
    console.warn("No se pudo conectar a la API de bodega MRO. Utilizando cantidades predefinidas.", err);
  }
}

let handoverState = { sbsData: {}, ubtNbsEdits: {}, machineMaintenance: {} };

async function loadHandoverState() {
  try {
    const res = await fetch('/api/handover-data');
    if (res.ok) {
      handoverState = await res.json();
      
      // Sync local localStorage modifications to the server if the server has no record of it yet
      const serverIsEmpty = Object.keys(handoverState.sbsData).length === 0 &&
                            Object.keys(handoverState.ubtNbsEdits).length === 0 &&
                            Object.keys(handoverState.machineMaintenance).length === 0;
                            
      if (serverIsEmpty) {
        let syncedCount = 0;
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key) {
            let category = null;
            if (key.startsWith("sbs_comment_") || key.startsWith("sbs_sap_") || key.startsWith("sbs_intervention_") || key.startsWith("sbs_notice_")) {
              category = "sbsData";
            } else if (key.startsWith("ubt_nbs_edit_")) {
              category = "ubtNbsEdits";
            } else if (key.startsWith("maintenance_data_")) {
              category = "machineMaintenance";
            }
            
            if (category) {
              const val = localStorage.getItem(key);
              try {
                const parsedVal = JSON.parse(val);
                handoverState[category][key] = parsedVal;
                await uploadSingleValToServer(category, key, parsedVal);
              } catch (e) {
                handoverState[category][key] = val;
                await uploadSingleValToServer(category, key, val);
              }
              syncedCount++;
            }
          }
        }
        if (syncedCount > 0) {
          console.log(`Sincronizados ${syncedCount} registros locales iniciales con el servidor.`);
        }
      }
    }
  } catch (err) {
    console.warn("No se pudo cargar el estado de handover del servidor. Usando fallback local.", err);
  }
}

async function uploadSingleValToServer(category, key, value) {
  try {
    await fetch('/api/handover-data/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category, key, value })
    });
  } catch (e) {
    console.warn("Fallo al subir valor individual al servidor:", e);
  }
}

function getHandoverVal(category, key, fallback) {
  if (handoverState && handoverState[category] && handoverState[category][key] !== undefined) {
    return handoverState[category][key];
  }
  const localVal = localStorage.getItem(key);
  if (localVal !== null) {
    try {
      return JSON.parse(localVal);
    } catch (e) {
      return localVal;
    }
  }
  return fallback;
}

async function setHandoverVal(category, key, value) {
  if (!handoverState) {
    handoverState = { sbsData: {}, ubtNbsEdits: {}, machineMaintenance: {} };
  }
  if (!handoverState[category]) {
    handoverState[category] = {};
  }
  handoverState[category][key] = value;
  
  try {
    const valStr = typeof value === 'object' ? JSON.stringify(value) : String(value);
    localStorage.setItem(key, valStr);
  } catch (e) {
    console.warn("Failed to write to localStorage:", e);
  }
  
  try {
    const res = await fetch('/api/handover-data/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category, key, value })
    });
    if (res.ok) {
      handoverState = await res.json();
    }
  } catch (e) {
    console.warn("Error al sincronizar datos de handover con el servidor:", e);
  }
}

// Background polling to keep other users' browsers synchronized in real-time
function startHandoverStatePolling() {
  setInterval(async () => {
    try {
      // Don't poll if the document is not visible/hidden to save bandwidth
      if (document.hidden) return;

      // Auto-determine active shift based on current time (if user hasn't manually overridden it)
      const currentRealShift = getCurrentShift();
      const shiftSelect = document.getElementById("shift-select");
      if (shiftSelect && !hasUserManuallyChangedShift && shiftSelect.value !== currentRealShift) {
        console.log(`[Auto Shift] Transición horaria detectada. Cambiando al turno: ${currentRealShift}`);
        shiftSelect.value = currentRealShift;
        initFlowChart(currentRealShift);
      }
      
      const res = await fetch('/api/handover-data');
      if (!res.ok) throw new Error("API failed");
      const serverState = await res.json();
      
      // Deep compare JSON representation of state
      if (JSON.stringify(serverState) !== JSON.stringify(handoverState)) {
        console.log("Sincronización: Datos de handover actualizados en servidor. Refrescando vistas...");
        handoverState = serverState;
        
        // Sync local storage so it matches
        syncHandoverToLocalStorage(serverState);
        
        // Safely refresh UI elements
        refreshUIFromHandover();
      }
    } catch (err) {
      console.warn("Error al sincronizar datos de handover en segundo plano:", err);
    }
  }, 4000); // Poll every 4 seconds
}

// Keep localStorage updated with any received backend state
function syncHandoverToLocalStorage(state) {
  try {
    for (const category in state) {
      for (const key in state[category]) {
        const val = state[category][key];
        const valStr = typeof val === 'object' ? JSON.stringify(val) : String(val);
        localStorage.setItem(key, valStr);
      }
    }
  } catch (e) {
    console.warn("Error al actualizar localStorage en sincronización:", e);
  }
}

// Re-render UI views dynamically when background updates are received
function refreshUIFromHandover() {
  const currentShift = document.getElementById("shift-select")?.value || "tarde";
  
  // 1. Refresh SBS Table fields in-place (Teams/Word style) without resetting focus or losing cursor
  updateSbsTableCellsInPlace(currentShift);
  
  // 2. Refresh UBT/NBS View if currently visible
  const ubtView = document.getElementById("ubt-nbs-view");
  if (ubtView && ubtView.classList.contains("active")) {
    // Re-render without resetting the search inputs focus if possible
    populateUbtNbsData();
  }
  
  // 3. Refresh Mezzanina View if currently visible
  const mezzView = document.getElementById("mezzanina-view");
  if (mezzView && mezzView.classList.contains("active")) {
    renderMezzaninaView();
  }
  
  // 4. Refresh Details Drawer if open and the user is not actively editing inside it
  if (selectedMachine) {
    const isEditingDrawer = document.activeElement && document.activeElement.closest('#details-drawer');
    if (!isEditingDrawer) {
      const cardElement = document.querySelector(`.machine-card[data-id="${selectedMachine.id}"]`);
      if (cardElement) {
        handleMachineSelection(selectedMachine, cardElement);
      }
    }
  }
}

// Check for file modifications dynamically and auto-reload the page
function startLiveReload() {
  let lastTimestamp = 0;
  let isReconnecting = false;
  
  async function poll() {
    try {
      const res = await fetch(`/api/live-reload?since=${lastTimestamp}`);
      if (!res.ok) throw new Error("HTTP error");
      const data = await res.json();
      
      // If we were reconnecting and succeeded, reload page to load new files
      if (isReconnecting) {
        console.log("[Live Reload] Reconnected to server. Reloading page...");
        window.location.reload();
        return;
      }
      
      lastTimestamp = data.timestamp;
      
      if (data.reload) {
        console.log("[Live Reload] Change detected. Reloading page...");
        window.location.reload();
        return;
      }
      
      // Poll again immediately
      setTimeout(poll, 100);
    } catch (err) {
      // Connection failed (server is likely restarting after a python change)
      isReconnecting = true;
      console.log("[Live Reload] Connection lost. Reconnecting...");
      setTimeout(poll, 1500); // Retry reconnecting in 1.5 seconds
    }
  }
  
  poll();
}

// Update specific cells of the SBS table dynamically to provide fluid sync without full table flashes
function updateSbsTableCellsInPlace(shiftKey) {
  const tableBody = document.getElementById("sbs-table-body");
  if (!tableBody) return;
  
  const cells = tableBody.querySelectorAll("[contenteditable='true']");
  cells.forEach(cell => {
    // If the operator is actively editing this cell, skip it to prevent cursor displacement
    if (document.activeElement === cell) return;
    
    const hour = cell.dataset.hour;
    const col = cell.dataset.col;
    if (!hour || !col) return;
    
    let serverVal = getHandoverVal("sbsData", `sbs_${col}_${shiftKey}_${hour}`, null);
    if (serverVal === null) {
      serverVal = getDefaultSbsValue(shiftKey, hour, col);
    }
    
    if (cell.innerText.trim() !== serverVal.trim()) {
      cell.innerText = serverVal;
      flashCell(cell);
      
      // If it is a SAP cell, handle button removal and status styling fluidly
      if (col === "sap") {
        const hasOt = serverVal.toUpperCase().startsWith("OT-");
        const container = cell.closest('.sap-cell-container');
        if (container) {
          const btn = container.querySelector('.sap-btn');
          if (btn && (hasOt || serverVal === "-")) {
            btn.remove();
          } else if (!btn && !hasOt && serverVal !== "-") {
            const newBtn = document.createElement('button');
            newBtn.className = 'sap-btn';
            newBtn.title = 'Generar Orden de Trabajo en SAP';
            newBtn.innerHTML = '<i class="fa-solid fa-bolt"></i>';
            newBtn.onclick = function() {
              const currentComm = getHandoverVal("sbsData", `sbs_comment_${shiftKey}_${hour}`, "");
              window.openSapCreateModal(shiftKey, hour, serverVal, currentComm);
            };
            container.appendChild(newBtn);
          }
          
          if (hasOt) {
            cell.style.color = '#10b981';
            cell.style.backgroundColor = 'rgba(16, 185, 129, 0.05)';
            cell.style.fontWeight = '700';
          } else {
            cell.style.color = '';
            cell.style.backgroundColor = '';
            cell.style.fontWeight = '';
          }
        }
      }
    }
  });
}

// Retrieve default Goodyear SBS metrics fallback if no user handover comments exist yet
function getDefaultSbsValue(shiftKey, hourStr, col) {
  const data = cachedRatesData || shiftFlowData[shiftKey];
  if (!data) return "";
  const idx = data.labels.indexOf(hourStr);
  if (idx === -1) return "";
  
  const inVal = data.entrada[idx];
  const outVal = data.salida[idx];
  const inboundMeta = 11.0;
  const outboundMeta = 7.5;
  
  if (col === "comment") {
    if (inVal === 0 && outVal === 0) return "Pendiente / Turno Futuro";
    if (inVal < inboundMeta && outVal < outboundMeta) return "Tasa Limitada (Bajo Meta)";
    if (inVal < inboundMeta) return "Inbound bajo meta";
    if (outVal < outboundMeta) return "Outbound bajo meta";
    return "Cumplimiento Óptimo";
  }
  if (col === "sap") {
    return `SAP-AS-${100 + idx * 7}`;
  }
  const isCritical = (inVal < inboundMeta || outVal < outboundMeta) && !(inVal === 0 && outVal === 0);
  if (col === "intervention") {
    return isCritical ? `${10 + (idx % 3) * 5} min` : "-";
  }
  if (col === "notice") {
    return isCritical ? `AV-4008${idx}` : "-";
  }
  return "";
}

// Detect active shift dynamically based on system hour
function getCurrentShift() {
  const currentHour = new Date().getHours();
  if (currentHour >= 6 && currentHour < 14) return "manana";
  if (currentHour >= 14 && currentHour < 22) return "tarde";
  return "noche";
}

// Temporary highlight cell flash animation to visually notify collaborative edits
function flashCell(cell) {
  cell.classList.remove("cell-flash");
  void cell.offsetWidth; // trigger reflow
  cell.classList.add("cell-flash");
  
  setTimeout(() => {
    cell.classList.remove("cell-flash");
  }, 1600);
}

// Open SAP Work Order Creation Modal and populate default fields
window.openSapCreateModal = function(shift, hour, sapCode, comment) {
  const modal = document.getElementById("sap-create-modal");
  if (!modal) return;

  // Set hidden values
  document.getElementById("sap-row-shift").value = shift;
  document.getElementById("sap-row-hour").value = hour;

  // Set display fields
  document.getElementById("sap-row-interval-display").value = `Turno ${shift.toUpperCase()} - Hora ${hour}`;
  document.getElementById("sap-row-aviso-display").value = sapCode;
  
  // Clean description of any carriage returns and insert it
  document.getElementById("sap-row-description").value = comment ? comment.trim() : "";

  // Populate machines dropdown dynamically
  const select = document.getElementById("sap-row-machine-select");
  if (select) {
    // Sort machines by ID so it's clean
    const sortedMachines = [...machinesData].sort((a, b) => a.id.localeCompare(b.id));
    select.innerHTML = sortedMachines.map(m => `
      <option value="${m.id}">${m.id} (${m.name}) - ${m.type}</option>
    `).join('');
    
    // Smart default: if the comment mentions a machine ID or crane number, try to pre-select it!
    const commentLower = (comment || "").toLowerCase();
    let preSelectedMachineId = null;
    
    for (const m of machinesData) {
      const matchName = m.name.toLowerCase();
      const matchId = m.id.toLowerCase();
      // Match "crane 03" or "L504-CRANE03" or "crane 3"
      const shortName = matchName.replace(/\s+/g, '');
      const cleanedComment = commentLower.replace(/\s+/g, '');
      
      if (cleanedComment.includes(matchId) || cleanedComment.includes(shortName)) {
        preSelectedMachineId = m.id;
        break;
      }
      
      // Match Crane numbers specifically (e.g. "crane 3" -> match crane 03)
      const craneMatch = matchName.match(/crane\s*0?(\d+)/);
      if (craneMatch) {
        const num = craneMatch[1];
        if (commentLower.includes(`crane ${num}`) || commentLower.includes(`crane${num}`) || commentLower.includes(`pasillo ${num}`) || commentLower.includes(`pasillo${num}`)) {
          preSelectedMachineId = m.id;
          break;
        }
      }
    }
    
    if (preSelectedMachineId) {
      select.value = preSelectedMachineId;
    }
  }

  modal.classList.add("active");
};

// Close SAP Work Order Creation Modal
window.closeSapCreateModal = function() {
  const modal = document.getElementById("sap-create-modal");
  if (modal) {
    modal.classList.remove("active");
  }
};

// Handle submission of SAP creation form
async function handleSapCreateSubmit(e) {
  e.preventDefault();
  
  const shift = document.getElementById("sap-row-shift").value;
  const hour = document.getElementById("sap-row-hour").value;
  const machine_id = document.getElementById("sap-row-machine-select").value;
  const description = document.getElementById("sap-row-description").value.trim();
  
  try {
    const response = await fetch('/api/sap/create-order', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shift, hour, machine_id, description })
    });
    
    if (!response.ok) throw new Error("SAP integration simulation failed");
    
    const data = await response.json();
    
    // Sync local state
    handoverState = data.updated_state;
    syncHandoverToLocalStorage(data.updated_state);
    
    // Update local UI in-place (updates the SAP cell style and deletes the button)
    updateSbsTableCellsInPlace(shift);
    
    // If the sidebar drawer for the selected machine is currently open, reload it!
    if (selectedMachine && selectedMachine.id === machine_id) {
      const cardElement = document.querySelector(`.machine-card[data-id="${machine_id}"]`);
      if (cardElement) {
        // Re-trigger drawer selection to show the newly added OT in the tab
        handleMachineSelection(selectedMachine, cardElement);
        // Switch to the maintenance tab automatically so the operator sees the new OT!
        switchDrawerTab("tab-mantenimiento");
      }
    }
    
    // Show success toast notification
    showToast(
      "Orden Generada en SAP",
      `Se ha creado la orden ${data.ot_number} asociada al equipo ${machine_id} de forma exitosa.`
    );
    
    closeSapCreateModal();
  } catch (err) {
    console.error(err);
    showToast("Error de Conexión", "No se pudo comunicar con el servidor para generar la orden SAP.", "error");
  }
}

// Display float Toast notifications at the top-right corner
function showToast(title, message, type = "success") {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    container.className = "toast-container";
    document.body.appendChild(container);
  }
  
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <i class="fa-solid ${type === 'success' ? 'fa-circle-check' : 'fa-circle-xmark'}" 
       style="color: ${type === 'success' ? '#10b981' : '#ef4444'}; font-size: 18px; margin-top: 1px;"></i>
    <div class="toast-content">
      <h5>${title}</h5>
      <p>${message}</p>
    </div>
  `;
  
  container.appendChild(toast);
  
  // Auto dismiss after 4.5 seconds
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(50px) scale(0.9)";
    setTimeout(() => {
      toast.remove();
    }, 350);
  }, 4500);
}


