const machinesData = [
  // CRANES
  { id: "L504-CRANE01", name: "CRANE 01", type: "Grúa (Crane)", status: "Running", efficiency: 96.5, stoppedTime: "0.2h", lastFailure: "Ninguna" },
  { id: "L504-CRANE02", name: "CRANE 02", type: "Grúa (Crane)", status: "Running", efficiency: 94.2, stoppedTime: "0.5h", lastFailure: "Ajuste de sensor" },
  { id: "L504-CRANE03", name: "CRANE 03", type: "Grúa (Crane)", status: "Stopped", efficiency: 82.1, stoppedTime: "2.4h", lastFailure: "Fallo de comunicación PLC" },
  { id: "L504-CRANE04", name: "CRANE 04", type: "Grúa (Crane)", status: "Stopped", efficiency: 82.0, stoppedTime: "2.5h", lastFailure: "Fallo de posicionamiento horizontal" },
  { id: "L504-CRANE05", name: "CRANE 05", type: "Grúa (Crane)", status: "Running", efficiency: 91.5, stoppedTime: "1.1h", lastFailure: "Fallo de posicionamiento" },
  { id: "L504-CRANE06", name: "CRANE 06", type: "Grúa (Crane)", status: "Running", efficiency: 97.2, stoppedTime: "0.1h", lastFailure: "Ninguna" },
  { id: "L504-CRANE07", name: "CRANE 07", type: "Grúa (Crane)", status: "Stopped", efficiency: 78.4, stoppedTime: "3.2h", lastFailure: "Sobrecorriente en motor" },
  { id: "L504-CRANE08", name: "CRANE 08", type: "Grúa (Crane)", status: "Running", efficiency: 95.8, stoppedTime: "0.3h", lastFailure: "Ninguna" },
  { id: "L504-CRANE09", name: "CRANE 09", type: "Grúa (Crane)", status: "Running", efficiency: 96.1, stoppedTime: "0.2h", lastFailure: "Ninguna" },
  { id: "L504-CRANE10", name: "CRANE 10", type: "Grúa (Crane)", status: "Running", efficiency: 93.9, stoppedTime: "0.7h", lastFailure: "Obstrucción física leve" },
  { id: "L504-CRANE11", name: "CRANE 11", type: "Grúa (Crane)", status: "Running", efficiency: 98.7, stoppedTime: "0.0h", lastFailure: "Ninguna" },

  // HORSESHOES
  { id: "L504-HS400B", name: "HORSESHOE 400B", type: "Herradura (Horseshoe)", status: "Running", efficiency: 92.4, stoppedTime: "0.8h", lastFailure: "Atasco de bandeja" },
  { id: "L504-HS500A", name: "HORSESHOE 500A", type: "Herradura (Horseshoe)", status: "Running", efficiency: 95.0, stoppedTime: "0.4h", lastFailure: "Ninguna" },
  { id: "L504-HS500B", name: "HORSESHOE 500B", type: "Herradura (Horseshoe)", status: "Running", efficiency: 96.0, stoppedTime: "0.0h", lastFailure: "Ninguna" },
  { id: "L504-HS600A", name: "HORSESHOE 600A", type: "Herradura (Horseshoe)", status: "Running", efficiency: 94.6, stoppedTime: "0.5h", lastFailure: "Ninguna" },
  { id: "L504-HS600B", name: "HORSESHOE 600B", type: "Herradura (Horseshoe)", status: "Running", efficiency: 97.1, stoppedTime: "0.2h", lastFailure: "Ninguna" },

  // PRESS ROBOTS
  { id: "L504-400B", name: "PRESS ROBOT 400B", type: "Robot de Prensa", status: "Running", efficiency: 91.8, stoppedTime: "0.9h", lastFailure: "Temperatura elevada", stateDistribution: { idle: 11.5, downtime: 9.2, cortinas: 1.5, prensa: 3.0, despachando: 74.8 } },
  { id: "L504-500A", name: "PRESS ROBOT 500A", type: "Robot de Prensa", status: "Running", efficiency: 96.0, stoppedTime: "0.3h", lastFailure: "Ninguna", stateDistribution: { idle: 8.0, downtime: 4.0, cortinas: 1.2, prensa: 1.8, despachando: 85.0 } },
  { id: "L504-500B", name: "PRESS ROBOT 500B", type: "Robot de Prensa", status: "Running", efficiency: 94.8, stoppedTime: "0.4h", lastFailure: "Ninguna", stateDistribution: { idle: 12.0, downtime: 5.2, cortinas: 0.8, prensa: 1.5, despachando: 80.5 } },
  { id: "L504-600A", name: "PRESS ROBOT 600A", type: "Robot de Prensa", status: "Running", efficiency: 95.0, stoppedTime: "0.2h", lastFailure: "Ninguna", stateDistribution: { idle: 12.0, downtime: 3.5, cortinas: 0.8, prensa: 1.5, despachando: 82.2 } },
  { id: "L504-600B", name: "PRESS ROBOT 600B", type: "Robot de Prensa", status: "Running", efficiency: 95.5, stoppedTime: "0.3h", lastFailure: "Ninguna", stateDistribution: { idle: 10.0, downtime: 8.1, cortinas: 1.0, prensa: 2.1, despachando: 78.9 } },

  // ROBOTS
  { id: "L504-LOAD-ROBOT-1", name: "LOAD ROBOT 1", type: "Robot de Carga", status: "Running", efficiency: 96.7, stoppedTime: "0.2h", lastFailure: "Ninguna" },
  { id: "L504-LOAD-ROBOT-2", name: "LOAD ROBOT 2", type: "Robot de Carga", status: "Running", efficiency: 94.1, stoppedTime: "0.6h", lastFailure: "Calibración de ventosa" },
  { id: "L504-UNLOAD-ROBOT-1", name: "UNLOAD ROBOT 1", type: "Robot de Descarga", status: "Running", efficiency: 98.2, stoppedTime: "0.1h", lastFailure: "Ninguna" },
  { id: "L504-UNLOAD-ROBOT-2", name: "UNLOAD ROBOT 2", type: "Robot de Descarga", status: "Running", efficiency: 95.0, stoppedTime: "0.0h", lastFailure: "Ninguna" },

  // SERVIDORES
  { id: "L504-SERVIDORES", name: "SERVIDORES ASRS", type: "Servidores", status: "Running", efficiency: 99.9, stoppedTime: "0.0h", lastFailure: "Ninguna" },

  // PLUMMER MACHINES
  { id: "L504-PLMT01", name: "PLUMMER MACHINE 1", type: "Máquina Plummer", status: "Running", efficiency: 93.4, stoppedTime: "0.6h", lastFailure: "Ninguna" },
  { id: "L504-PLMT02", name: "PLUMMER MACHINE 2", type: "Máquina Plummer", status: "Running", efficiency: 92.0, stoppedTime: "0.8h", lastFailure: "Mantenimiento preventivo" },
  { id: "L504-PLMT03", name: "PLUMMER MACHINE 3", type: "Máquina Plummer", status: "Running", efficiency: 94.0, stoppedTime: "0.0h", lastFailure: "Ninguna" },
  { id: "L504-PLMT04", name: "LUBRICADORA MANUAL", type: "Lubricadora Manual", status: "Running", efficiency: 95.0, stoppedTime: "0.0h", lastFailure: "Ninguna" }
];
