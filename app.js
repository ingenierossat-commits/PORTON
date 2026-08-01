// app.js v1.00 — PWA de gestión de vehículos para el modo ESP-NOW de CANCELA

// UUIDs del módulo de coche (captura de MAC durante la alta)
const CAR_SERVICE_UUID = "7a2e0001-3c4b-4f2a-9d1e-6b8f0a1c2d3e";
const CAR_CHAR_MAC_UUID = "7a2e0002-3c4b-4f2a-9d1e-6b8f0a1c2d3e";

// UUIDs de CANCELA (gestión de la lista de vehículos autorizados)
const CANCELA_SERVICE_UUID = "7a2e0101-3c4b-4f2a-9d1e-6b8f0a1c2d3e";
const CANCELA_CHAR_LISTA_UUID = "7a2e0102-3c4b-4f2a-9d1e-6b8f0a1c2d3e";   // lectura: JSON con la lista actual
const CANCELA_CHAR_VOLCADO_UUID = "7a2e0103-3c4b-4f2a-9d1e-6b8f0a1c2d3e"; // escritura: JSON con la lista completa a guardar

let vehiculos = [];       // { mac, nombre, bloqueado, nuevo }
let cancelaChar = null;   // característica de volcado, una vez conectados
let cancelaConectada = false;

const btnVincular = document.getElementById('btnVincular');
const estadoVincular = document.getElementById('estadoVincular');
const btnConectarCancela = document.getElementById('btnConectarCancela');
const estadoCancela = document.getElementById('estadoCancela');
const listaVehiculosEl = document.getElementById('listaVehiculos');
const btnGuardar = document.getElementById('btnGuardar');

// ───────────────────────────────────────────────
// 1. Vincular vehículo nuevo (capturar MAC)
// ───────────────────────────────────────────────

btnVincular.addEventListener('click', async () => {
  try {
    estadoVincular.textContent = 'Buscando módulo de coche...';
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [CAR_SERVICE_UUID] }]
    });

    estadoVincular.textContent = 'Conectando...';
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(CAR_SERVICE_UUID);
    const charMac = await service.getCharacteristic(CAR_CHAR_MAC_UUID);

    const valor = await charMac.readValue();
    const mac = new TextDecoder().decode(valor);

    if (vehiculos.some(v => v.mac === mac)) {
      estadoVincular.textContent = `Este vehículo ya está en la lista (${mac})`;
    } else {
      vehiculos.push({ mac, nombre: 'Vehículo nuevo', bloqueado: false, nuevo: true });
      estadoVincular.textContent = `Capturado: ${mac}`;
      render();
    }

    device.gatt.disconnect();
  } catch (err) {
    estadoVincular.textContent = `Error: ${err.message}`;
  }
});

// ───────────────────────────────────────────────
// 2. Conectar con CANCELA y leer la lista actual
// ───────────────────────────────────────────────

btnConectarCancela.addEventListener('click', async () => {
  try {
    estadoCancela.textContent = 'Buscando CANCELA...';
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [CANCELA_SERVICE_UUID] }]
    });

    estadoCancela.textContent = 'Conectando...';
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(CANCELA_SERVICE_UUID);

    const charLista = await service.getCharacteristic(CANCELA_CHAR_LISTA_UUID);
    cancelaChar = await service.getCharacteristic(CANCELA_CHAR_VOLCADO_UUID);

    const valor = await charLista.readValue();
    const json = new TextDecoder().decode(valor);
    const listaCancela = JSON.parse(json || '[]');

    // Fusiona lo que ya sabe CANCELA con lo capturado en esta sesión (sin duplicar por MAC)
    listaCancela.forEach(v => {
      if (!vehiculos.some(x => x.mac === v.mac)) {
        vehiculos.push({ mac: v.mac, nombre: v.nombre, bloqueado: !!v.bloqueado, nuevo: false });
      }
    });

    cancelaConectada = true;
    estadoCancela.textContent = `Conectado. ${listaCancela.length} vehículo(s) en CANCELA.`;
    btnGuardar.style.display = 'block';
    render();
  } catch (err) {
    estadoCancela.textContent = `Error: ${err.message}`;
  }
});

// ───────────────────────────────────────────────
// 3. Guardar cambios (volcado completo)
// ───────────────────────────────────────────────

btnGuardar.addEventListener('click', async () => {
  if (!cancelaChar) return;
  try {
    btnGuardar.textContent = 'Guardando...';
    const payload = vehiculos.map(v => ({ mac: v.mac, nombre: v.nombre, bloqueado: v.bloqueado }));
    const json = JSON.stringify(payload);
    await cancelaChar.writeValue(new TextEncoder().encode(json));
    vehiculos.forEach(v => v.nuevo = false);
    btnGuardar.textContent = 'Guardado ✓';
    setTimeout(() => { btnGuardar.textContent = 'Guardar cambios en CANCELA'; }, 1500);
    render();
  } catch (err) {
    btnGuardar.textContent = 'Guardar cambios en CANCELA';
    estadoCancela.textContent = `Error al guardar: ${err.message}`;
  }
});

// ───────────────────────────────────────────────
// Render de la lista + acciones (nombrar, bloquear, borrar)
// ───────────────────────────────────────────────

function render() {
  if (vehiculos.length === 0) {
    listaVehiculosEl.innerHTML = '<div class="vacio">Todavía no hay vehículos</div>';
    return;
  }

  listaVehiculosEl.innerHTML = '';
  vehiculos.forEach((v, i) => {
    const row = document.createElement('div');
    row.className = 'veh-row';

    const info = document.createElement('div');
    info.className = 'veh-info';

    const inputNombre = document.createElement('input');
    inputNombre.className = 'veh-nombre';
    inputNombre.value = v.nombre;
    inputNombre.addEventListener('input', () => { v.nombre = inputNombre.value; });

    const mac = document.createElement('div');
    mac.className = 'veh-mac';
    mac.textContent = v.mac + (v.nuevo ? '' : '');

    info.appendChild(inputNombre);
    info.appendChild(mac);
    if (v.nuevo) {
      const badge = document.createElement('span');
      badge.className = 'badge pendiente';
      badge.textContent = 'pendiente';
      info.appendChild(badge);
    }

    const actions = document.createElement('div');
    actions.className = 'veh-actions';

    const btnBloq = document.createElement('button');
    btnBloq.className = 'icon-btn' + (v.bloqueado ? ' bloqueado' : '');
    btnBloq.title = v.bloqueado ? 'Desbloquear' : 'Bloqueo temporal';
    btnBloq.textContent = v.bloqueado ? '🔒' : '🔓';
    btnBloq.addEventListener('click', () => {
      v.bloqueado = !v.bloqueado;
      render();
    });

    const btnBorrar = document.createElement('button');
    btnBorrar.className = 'icon-btn borrar';
    btnBorrar.title = 'Borrar';
    btnBorrar.textContent = '✕';
    btnBorrar.addEventListener('click', () => {
      vehiculos.splice(i, 1);
      render();
    });

    actions.appendChild(btnBloq);
    actions.appendChild(btnBorrar);

    row.appendChild(info);
    row.appendChild(actions);
    listaVehiculosEl.appendChild(row);
  });
}

render();
