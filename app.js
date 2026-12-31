const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const CATEGORIAS = ['Vivienda','Alimentación','Transporte','Servicios','Salud','Educación','Deudas','Entretenimiento','Otros'];
const ESTADOS_BECA = ['Por inscribirse','Inscrito','En evaluación','Aprobada','Rechazada','Vencida'];
const ESTADOS_ACAD = ['Borrador','Sometido','En revisión','Revisión solicitada','Aceptado','Publicado','Rechazado'];
const TIPOS_ACAD = ['Paper','Trabajo de grado','Ponencia','Otro'];

const $ = s => document.querySelector(s);
const hoy = () => new Date().toISOString().slice(0, 10);
const fmt = n => Number(n || 0).toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const suma = (arr, campo) => arr.reduce((t, r) => t + Number(r[campo] || 0), 0);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const opciones = (lista, sel) => lista.map(o => `<option ${o === sel ? 'selected' : ''}>${esc(o)}</option>`).join('');
const diasHasta = f => {
  const h = new Date(); h.setHours(0, 0, 0, 0);
  return Math.round((new Date(f + 'T00:00:00') - h) / 86400000);
};
const nul = v => (v === '' || v === undefined ? null : v);

async function listar(tabla, orden = 'fecha', asc = false) {
  const { data, error } = await sb.from(tabla).select('*').order(orden, { ascending: asc });
  if (error) { alert(error.message); return []; }
  return data;
}

async function subirDoc(file) {
  if (!file || !file.name) return null;
  const { data: { user } } = await sb.auth.getUser();
  const ruta = `${user.id}/${Date.now()}_${file.name.replace(/[^\w.\-]/g, '_')}`;
  const { error } = await sb.storage.from('documentos').upload(ruta, file);
  if (error) { alert(error.message); return null; }
  return ruta;
}

// ===================== VISTAS =====================
const VISTAS = {};

VISTAS.dashboard = async () => {
  const [ing, gas, deu, ind, becas, acad] = await Promise.all([
    listar('ingresos'), listar('gastos'), listar('deudas', 'fecha_pago', true),
    listar('indrive'), listar('becas', 'fecha_limite', true), listar('academico')
  ]);
  const mes = hoy().slice(0, 7);
  const ingMes = ing.filter(r => r.fecha.startsWith(mes));
  const gasMes = gas.filter(r => r.fecha.startsWith(mes));
  const indMes = ind.filter(r => r.fecha.startsWith(mes));

  // Pagos pendientes: vencidos o con fecha en los próximos 7 días
  const pendientes = deu
    .filter(d => d.estado !== 'pagada' && d.fecha_pago && diasHasta(d.fecha_pago) <= 7)
    .sort((a, b) => diasHasta(a.fecha_pago) - diasHasta(b.fecha_pago));

  const becasCerca = becas.filter(b => b.fecha_limite && !['Aprobada','Rechazada','Vencida'].includes(b.estado) && diasHasta(b.fecha_limite) >= 0 && diasHasta(b.fecha_limite) <= 14);

  const filasPend = pendientes.map(d => {
    const dias = diasHasta(d.fecha_pago);
    const clase = dias < 0 ? 'urgente' : 'proxima';
    const txt = dias < 0 ? `Vencido hace ${-dias} día(s)` : dias === 0 ? 'Vence hoy' : `Vence en ${dias} día(s)`;
    return `<li><b>${esc(d.nombre)}</b> · ${fmt(d.cuota || d.saldo)} · <span class="${clase}">${txt}</span></li>`;
  }).join('');

  return `
    <h2>Panel principal</h2>
    <div class="card destacada" style="margin-bottom:14px">
      <b>Pagos pendientes y próximos a vencer</b>
      ${pendientes.length ? `<ul>${filasPend}</ul>` : '<p class="vacio">Sin pagos pendientes en los próximos 7 días.</p>'}
    </div>
    <div class="grid">
      <div class="card"><div class="vacio">Balance del mes (ingresos − gastos)</div>
        <div class="tot">${fmt(suma(ingMes, 'monto') - suma(gasMes, 'monto'))}</div></div>
      <div class="card"><div class="vacio">Deudas y tarjetas sin pagar</div>
        <div class="tot">${fmt(suma(deu.filter(d => d.estado !== 'pagada'), 'saldo'))}</div></div>
      <div class="card"><div class="vacio">Indrive neto del mes</div>
        <div class="tot">${fmt(suma(indMes, 'ingresos') - suma(indMes, 'gastos') - suma(indMes, 'costo_combustible'))}</div></div>
      <div class="card"><div class="vacio">Becas con fecha límite en 14 días</div>
        <div class="tot">${becasCerca.length}</div>
        ${becasCerca.map(b => `<div>${esc(b.nombre)} · ${b.fecha_limite}</div>`).join('')}</div>
      <div class="card"><div class="vacio">Documentos académicos activos</div>
        <div class="tot">${acad.filter(a => !['Publicado','Rechazado'].includes(a.estado)).length}</div></div>
    </div>`;
};

VISTAS.finanzas = async () => {
  const [ing, gas, deu] = await Promise.all([listar('ingresos'), listar('gastos'), listar('deudas')]);
  const tarjetas = deu.filter(d => d.tipo === 'tarjeta');
  const porCat = CATEGORIAS.map(c => [c, suma(gas.filter(g => g.categoria === c), 'monto')]).filter(x => x[1] > 0);

  return `
    <h2>Finanzas</h2>
    <div class="grid">
      <div class="card"><div class="vacio">Ingresos totales</div><div class="tot">${fmt(suma(ing, 'monto'))}</div></div>
      <div class="card"><div class="vacio">Gastos totales</div><div class="tot">${fmt(suma(gas, 'monto'))}</div></div>
      <div class="card"><div class="vacio">Balance</div><div class="tot">${fmt(suma(ing, 'monto') - suma(gas, 'monto'))}</div></div>
    </div>

    <h3>Nuevo ingreso</h3>
    <form data-form="ingreso">
      <label>Fecha<input type="date" name="fecha" value="${hoy()}" required></label>
      <label>Concepto<input name="concepto" required></label>
      <label>Monto<input type="number" step="any" name="monto" required></label>
      <button>Guardar</button>
    </form>
    <div class="tabla-wrap"><table>
      <tr><th>Fecha</th><th>Concepto</th><th>Monto</th><th></th></tr>
      ${ing.map(r => `<tr><td>${r.fecha}</td><td>${esc(r.concepto)}</td><td>${fmt(r.monto)}</td>
        <td><button class="mini peligro" data-borrar="ingresos" data-id="${r.id}">Borrar</button></td></tr>`).join('') || '<tr><td class="vacio">Sin registros</td></tr>'}
    </table></div>

    <h3>Nuevo gasto</h3>
    <form data-form="gasto">
      <label>Fecha<input type="date" name="fecha" value="${hoy()}" required></label>
      <label>Categoría<select name="categoria">${opciones(CATEGORIAS)}</select></label>
      <label>Concepto<input name="concepto"></label>
      <label>Monto<input type="number" step="any" name="monto" required></label>
      <button>Guardar</button>
    </form>
    <div class="tabla-wrap"><table>
      <tr><th>Fecha</th><th>Categoría</th><th>Concepto</th><th>Monto</th><th></th></tr>
      ${gas.map(r => `<tr><td>${r.fecha}</td><td>${esc(r.categoria)}</td><td>${esc(r.concepto)}</td><td>${fmt(r.monto)}</td>
        <td><button class="mini peligro" data-borrar="gastos" data-id="${r.id}">Borrar</button></td></tr>`).join('') || '<tr><td class="vacio">Sin registros</td></tr>'}
    </table></div>
    ${porCat.length ? `<h3>Gastos por categoría</h3><ul>${porCat.map(([c, v]) => `<li>${c}: ${fmt(v)}</li>`).join('')}</ul>` : ''}

    <h3>Tarjetas de crédito</h3>
    <form data-form="tarjeta">
      <label>Nombre<input name="nombre" required></label>
      <label>Saldo<input type="number" step="any" name="saldo"></label>
      <label>Tasa (% EA)<input type="number" step="any" name="tasa"></label>
      <label>Pago mínimo / cuota<input type="number" step="any" name="cuota"></label>
      <label>Fecha de pago<input type="date" name="fecha_pago"></label>
      <button>Guardar</button>
    </form>
    <div class="tabla-wrap"><table>
      <tr><th>Tarjeta</th><th>Saldo</th><th>Tasa</th><th>Pago mín.</th><th>Fecha pago</th><th></th></tr>
      ${tarjetas.map(t => `<tr><td>${esc(t.nombre)}</td><td>${fmt(t.saldo)}</td><td>${t.tasa ?? ''}</td><td>${fmt(t.cuota)}</td><td>${t.fecha_pago || ''}</td>
        <td><button class="mini peligro" data-borrar="deudas" data-id="${t.id}">Borrar</button></td></tr>`).join('') || '<tr><td class="vacio">Sin tarjetas</td></tr>'}
    </table></div>`;
};

VISTAS.deudas = async () => {
  const deu = (await listar('deudas', 'fecha_pago', true)).filter(d => d.tipo === 'deuda');
  const filas = deu.map(d => {
    const dias = d.fecha_pago ? diasHasta(d.fecha_pago) : null;
    const clase = d.estado === 'pagada' ? 'ok' : dias !== null && dias < 0 ? 'urgente' : dias !== null && dias <= 7 ? 'proxima' : '';
    return `<tr>
      <td>${esc(d.nombre)}</td><td>${fmt(d.saldo)}</td><td>${d.tasa ?? ''}</td><td>${fmt(d.cuota)}</td>
      <td class="${clase}">${d.fecha_pago || ''} ${dias !== null && d.estado !== 'pagada' ? `(${dias} d)` : ''}</td>
      <td>${esc(d.estado)}</td>
      <td>
        ${d.estado !== 'pagada' ? `<button class="mini sec" data-pagar="${d.id}">Marcar pagada</button>` : ''}
        <button class="mini peligro" data-borrar="deudas" data-id="${d.id}">Borrar</button>
      </td></tr>`;
  }).join('');

  return `
    <h2>Recordatorios de deudas</h2>
    <form data-form="deuda">
      <label>Nombre<input name="nombre" required></label>
      <label>Saldo<input type="number" step="any" name="saldo"></label>
      <label>Tasa (%)<input type="number" step="any" name="tasa"></label>
      <label>Cuota mensual<input type="number" step="any" name="cuota"></label>
      <label>Fecha de pago<input type="date" name="fecha_pago" required></label>
      <button>Guardar</button>
    </form>
    <div class="tabla-wrap"><table>
      <tr><th>Deuda</th><th>Saldo</th><th>Tasa</th><th>Cuota</th><th>Próximo pago</th><th>Estado</th><th></th></tr>
      ${filas || '<tr><td class="vacio">Sin deudas registradas</td></tr>'}
    </table></div>`;
};

VISTAS.indrive = async () => {
  const reg = await listar('indrive');
  const totKm = suma(reg, 'km');
  const totCosto = suma(reg, 'costo_combustible');
  const neto = suma(reg, 'ingresos') - suma(reg, 'gastos') - totCosto;

  return `
    <h2>Indrive</h2>
    <div class="grid">
      <div class="card"><div class="vacio">Kilómetros totales</div><div class="tot">${totKm.toFixed(1)} km</div></div>
      <div class="card"><div class="vacio">Costo combustible total</div><div class="tot">${fmt(totCosto)}</div></div>
      <div class="card"><div class="vacio">Neto (ingresos − gastos − combustible)</div><div class="tot">${fmt(neto)}</div></div>
    </div>
    <h3>Registro diario</h3>
    <form data-form="indrive">
      <label>Fecha<input type="date" name="fecha" value="${hoy()}" required></label>
      <label>Ingresos<input type="number" step="any" name="ingresos" value="0"></label>
      <label>Otros gastos<input type="number" step="any" name="gastos" value="0"></label>
      <label>Km recorridos<input type="number" step="any" name="km" required></label>
      <label>Rendimiento (km/galón)<input type="number" step="any" name="rendimiento" value="31"></label>
      <label>Precio galón (COP)<input type="number" step="any" name="precio_galon" value="15000"></label>
      <button>Guardar</button>
    </form>
    <div class="tabla-wrap"><table>
      <tr><th>Fecha</th><th>Ingresos</th><th>Gastos</th><th>Km</th><th>Galones</th><th>Combustible</th><th>Neto</th><th></th></tr>
      ${reg.map(r => `<tr><td>${r.fecha}</td><td>${fmt(r.ingresos)}</td><td>${fmt(r.gastos)}</td><td>${r.km}</td>
        <td>${Number(r.galones).toFixed(2)}</td><td>${fmt(r.costo_combustible)}</td>
        <td>${fmt(r.ingresos - r.gastos - r.costo_combustible)}</td>
        <td><button class="mini peligro" data-borrar="indrive" data-id="${r.id}">Borrar</button></td></tr>`).join('') || '<tr><td class="vacio">Sin registros</td></tr>'}
    </table></div>
    <p class="vacio">Galones = km ÷ rendimiento. Costo = galones × precio del galón.</p>`;
};

VISTAS.becas = async () => {
  const becas = await listar('becas', 'fecha_limite', true);
  return `
    <h2>Becas y convocatorias</h2>
    <form data-form="beca">
      <label>Nombre<input name="nombre" required></label>
      <label>Entidad<input name="entidad"></label>
      <label>Fecha límite<input type="date" name="fecha_limite"></label>
      <label>Estado<select name="estado">${opciones(ESTADOS_BECA)}</select></label>
      <label>Notas<input name="notas"></label>
      <button>Guardar</button>
    </form>
    <div class="tabla-wrap"><table>
      <tr><th>Convocatoria</th><th>Entidad</th><th>Fecha límite</th><th>Estado</th><th>Notas</th><th></th></tr>
      ${becas.map(b => {
        const d = b.fecha_limite ? diasHasta(b.fecha_limite) : null;
        return `<tr><td>${esc(b.nombre)}</td><td>${esc(b.entidad)}</td>
          <td class="${d !== null && d >= 0 && d <= 14 ? 'proxima' : ''}">${b.fecha_limite || ''}${d !== null && d >= 0 ? ` (${d} d)` : ''}</td>
          <td><select data-campo="estado" data-tabla="becas" data-id="${b.id}">${opciones(ESTADOS_BECA, b.estado)}</select></td>
          <td>${esc(b.notas)}</td>
          <td><button class="mini peligro" data-borrar="becas" data-id="${b.id}">Borrar</button></td></tr>`;
      }).join('') || '<tr><td class="vacio">Sin convocatorias</td></tr>'}
    </table></div>`;
};

VISTAS.academico = async () => {
  const docs = await listar('academico', 'fecha_envio', false);
  return `
    <h2>Seguimiento académico</h2>
    <form data-form="academico">
      <label>Tipo<select name="tipo">${opciones(TIPOS_ACAD)}</select></label>
      <label>Título<input name="titulo" required></label>
      <label>Estado<select name="estado">${opciones(ESTADOS_ACAD)}</select></label>
      <label>Fecha de envío<input type="date" name="fecha_envio"></label>
      <label>Notas<input name="notas"></label>
      <label>Adjunto<input type="file" name="archivo"></label>
      <button>Guardar</button>
    </form>
    <div class="tabla-wrap"><table>
      <tr><th>Tipo</th><th>Título</th><th>Estado</th><th>Envío</th><th>Notas</th><th>Archivo</th><th></th></tr>
      ${docs.map(d => `<tr><td>${esc(d.tipo)}</td><td>${esc(d.titulo)}</td>
        <td><select data-campo="estado" data-tabla="academico" data-id="${d.id}">${opciones(ESTADOS_ACAD, d.estado)}</select></td>
        <td>${d.fecha_envio || ''}</td><td>${esc(d.notas)}</td>
        <td>${d.archivo_path ? `<button class="mini sec" data-ver="${esc(d.archivo_path)}">Ver</button>` : ''}</td>
        <td><button class="mini peligro" data-borrar="academico" data-id="${d.id}" data-archivo="${esc(d.archivo_path || '')}">Borrar</button></td></tr>`).join('') || '<tr><td class="vacio">Sin documentos</td></tr>'}
    </table></div>`;
};

// ===================== ACCIONES =====================
const ACCIONES = {
  login: async f => {
    const d = Object.fromEntries(new FormData(f));
    const { error } = await sb.auth.signInWithPassword({ email: d.email, password: d.password });
    if (error) alert(error.message);
  },
  ingreso: async f => {
    const d = Object.fromEntries(new FormData(f));
    await sb.from('ingresos').insert({ fecha: d.fecha, concepto: d.concepto, monto: Number(d.monto) });
  },
  gasto: async f => {
    const d = Object.fromEntries(new FormData(f));
    await sb.from('gastos').insert({ fecha: d.fecha, categoria: d.categoria, concepto: d.concepto, monto: Number(d.monto) });
  },
  tarjeta: async f => {
    const d = Object.fromEntries(new FormData(f));
    await sb.from('deudas').insert({ tipo: 'tarjeta', nombre: d.nombre, saldo: Number(d.saldo) || null,
      tasa: Number(d.tasa) || null, cuota: Number(d.cuota) || null, fecha_pago: nul(d.fecha_pago) });
  },
  deuda: async f => {
    const d = Object.fromEntries(new FormData(f));
    await sb.from('deudas').insert({ tipo: 'deuda', nombre: d.nombre, saldo: Number(d.saldo) || null,
      tasa: Number(d.tasa) || null, cuota: Number(d.cuota) || null, fecha_pago: nul(d.fecha_pago) });
  },
  indrive: async f => {
    const d = Object.fromEntries(new FormData(f));
    const km = Number(d.km) || 0, rend = Number(d.rendimiento) || 31, precio = Number(d.precio_galon) || 0;
    const galones = km / rend;
    await sb.from('indrive').insert({ fecha: d.fecha, ingresos: Number(d.ingresos) || 0, gastos: Number(d.gastos) || 0,
      km, rendimiento: rend, precio_galon: precio, galones, costo_combustible: galones * precio });
  },
  beca: async f => {
    const d = Object.fromEntries(new FormData(f));
    await sb.from('becas').insert({ nombre: d.nombre, entidad: d.entidad, fecha_limite: nul(d.fecha_limite), estado: d.estado, notas: d.notas });
  },
  academico: async f => {
    const d = Object.fromEntries(new FormData(f));
    const archivo_path = await subirDoc(f.archivo.files[0]);
    await sb.from('academico').insert({ tipo: d.tipo, titulo: d.titulo, estado: d.estado,
      fecha_envio: nul(d.fecha_envio), notas: d.notas, archivo_path });
  }
};

async function borrar(tabla, id, archivo) {
  if (!confirm('¿Eliminar este registro?')) return;
  if (archivo) await sb.storage.from('documentos').remove([archivo]);
  const { error } = await sb.from(tabla).delete().eq('id', id);
  if (error) alert(error.message);
}

// ===================== EVENTOS Y ARRANQUE =====================
document.addEventListener('submit', async e => {
  const f = e.target;
  if (!f.dataset.form) return;
  e.preventDefault();
  await ACCIONES[f.dataset.form](f);
  if (f.dataset.form !== 'login') render();
});

document.addEventListener('click', async e => {
  const t = e.target;
  if (t.id === 'salir') { e.preventDefault(); await sb.auth.signOut(); return render(); }
  if (t.dataset.borrar) { await borrar(t.dataset.borrar, t.dataset.id, t.dataset.archivo); return render(); }
  if (t.dataset.pagar) { await sb.from('deudas').update({ estado: 'pagada' }).eq('id', t.dataset.pagar); return render(); }
  if (t.dataset.ver) {
    const { data, error } = await sb.storage.from('documentos').createSignedUrl(t.dataset.ver, 300);
    if (error) return alert(error.message);
    window.open(data.signedUrl, '_blank');
  }
});

document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.campo) {
    await sb.from(t.dataset.tabla).update({ [t.dataset.campo]: t.value }).eq('id', t.dataset.id);
    render();
  }
});

async function render() {
  const { data: { session } } = await sb.auth.getSession();
  $('#login').classList.toggle('oculto', !!session);
  $('#app').classList.toggle('oculto', !session);
  $('#menu').classList.toggle('oculto', !session);
  if (!session) return;

  const v = (location.hash || '#dashboard').slice(1);
  const vista = VISTAS[v] ? v : 'dashboard';
  document.querySelectorAll('nav a[data-v]').forEach(a => a.classList.toggle('activo', a.dataset.v === vista));
  $('#contenido').innerHTML = '<p class="vacio">Cargando…</p>';
  $('#contenido').innerHTML = await VISTAS[vista]();
}

window.addEventListener('hashchange', render);
sb.auth.onAuthStateChange(() => render());
render();
