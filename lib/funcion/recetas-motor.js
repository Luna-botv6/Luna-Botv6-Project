export const MAX_PASOS = 120;
export const MAX_ANIDADO = 3;
export const MAX_REPETICIONES = 50;
export const MAX_EJECUCIONES = 500;

const TIPOS = ['decir', 'guardar', 'preguntar', 'si', 'repetir', 'terminar'];
const MODOS = ['fijo', 'azar', 'sumar', 'restar'];
const OPERADORES = ['igual', 'distinto', 'mayor', 'menor', 'contiene'];
const MENCIONES = ['ninguna', 'autor', 'todos_lista', 'todos_oculto'];
const RE_VARIABLE = /^[a-zA-Z_][a-zA-Z0-9_]{0,29}$/;
const RE_PLACEHOLDER = /\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g;

function esObjeto(valor) {
  return !!valor && typeof valor === 'object' && !Array.isArray(valor);
}

function textoObligatorio(valor, campo, max) {
  const texto = String(valor == null ? '' : valor).trim();
  if (!texto) throw new Error(`Me falta el campo «${campo}».`);
  if (texto.length > max) throw new Error(`El campo «${campo}» no puede pasar de ${max} caracteres.`);
  return texto;
}

function entero(valor, descripcion, min, max) {
  const numero = Number(valor);
  if (!Number.isFinite(numero) || !Number.isInteger(numero) || numero < min || numero > max) {
    throw new Error(`${descripcion} tiene que ser un número entero entre ${min} y ${max}.`);
  }
  return numero;
}

function numero(valor, descripcion) {
  const numero = Number(valor);
  if (!Number.isFinite(numero) || Math.abs(numero) > 1000000000) {
    throw new Error(`${descripcion} tiene que ser un número válido.`);
  }
  return numero;
}

function variableValida(valor) {
  const variable = String(valor == null ? '' : valor).trim();
  if (!RE_VARIABLE.test(variable)) {
    throw new Error('El nombre de una variable solo puede tener letras, números y guion bajo, y no puede empezar con un número.');
  }
  return variable;
}

function normalizarLista(lista, nivel, definidas, ids, contador) {
  if (!Array.isArray(lista)) throw new Error('Los pasos tienen que ser una lista.');
  if (nivel > MAX_ANIDADO) throw new Error('Hay demasiados bloques anidados.');
  const salida = [];
  for (const paso of lista) {
    if (!esObjeto(paso)) throw new Error('Encontré un paso que no es válido.');
    contador.total++;
    if (contador.total > MAX_PASOS) throw new Error(`La receta no puede pasar de ${MAX_PASOS} pasos.`);
    if (!TIPOS.includes(paso.tipo)) throw new Error(`No conozco el tipo de paso «${paso.tipo}».`);

    let id = typeof paso.id === 'string' ? paso.id.trim() : '';
    if (!id) id = 'p' + contador.total;
    if (id.length > 40) throw new Error('El identificador de un paso es demasiado largo.');
    if (ids.has(id)) throw new Error(`El paso «${id}» está repetido.`);
    ids.add(id);

    if (paso.tipo === 'decir') {
      const mencion = paso.mencion == null ? 'ninguna' : String(paso.mencion);
      if (!MENCIONES.includes(mencion)) throw new Error('La opción de menciones de un paso no es válida.');
      salida.push({
        id,
        tipo: 'decir',
        texto: textoObligatorio(paso.texto, 'texto', 2000),
        mencion
      });
      continue;
    }

    if (paso.tipo === 'guardar') {
      const variable = variableValida(paso.variable);
      const modo = paso.modo == null ? 'fijo' : String(paso.modo);
      if (!MODOS.includes(modo)) throw new Error('La opción de un paso «Guardar variable» no es válida.');
      definidas.add(variable);
      const limpio = { id, tipo: 'guardar', variable, modo };
      if (modo === 'fijo') {
        limpio.valor = String(paso.valor == null ? '' : paso.valor).trim().slice(0, 200);
      } else if (modo === 'azar') {
        limpio.desde = entero(paso.desde == null ? 1 : paso.desde, 'El número «desde» del azar', -1000000000, 1000000000);
        limpio.hasta = entero(paso.hasta == null ? 100 : paso.hasta, 'El número «hasta» del azar', -1000000000, 1000000000);
        if (limpio.desde > limpio.hasta) throw new Error('En el azar, el número «desde» no puede ser mayor que el «hasta».');
      } else {
        limpio.numero = numero(paso.numero == null ? 1 : paso.numero, 'El número para sumar o restar');
      }
      salida.push(limpio);
      continue;
    }

    if (paso.tipo === 'preguntar') {
      const variable = variableValida(paso.variable);
      definidas.add(variable);
      salida.push({
        id,
        tipo: 'preguntar',
        variable,
        texto: textoObligatorio(paso.texto, 'pregunta', 2000),
        espera: entero(paso.espera == null ? 60 : paso.espera, 'La espera de una pregunta', 5, 600)
      });
      continue;
    }

    if (paso.tipo === 'si') {
      const operador = paso.operador == null ? 'igual' : String(paso.operador);
      if (!OPERADORES.includes(operador)) throw new Error('La comparación de un paso «Si» no es válida.');
      const contra = paso.contra === 'variable' ? 'variable' : 'valor';
      const limpio = {
        id,
        tipo: 'si',
        variable: variableValida(paso.variable),
        operador,
        contra,
        entonces: normalizarLista(paso.entonces || [], nivel + 1, definidas, ids, contador),
        siNo: normalizarLista(paso.siNo || [], nivel + 1, definidas, ids, contador)
      };
      if (contra === 'variable') {
        limpio.variableContra = variableValida(paso.variableContra);
      } else {
        limpio.valor = String(paso.valor == null ? '' : paso.valor).trim().slice(0, 200);
      }
      salida.push(limpio);
      continue;
    }

    if (paso.tipo === 'repetir') {
      const pasos = normalizarLista(paso.pasos || [], nivel + 1, definidas, ids, contador);
      if (!pasos.length) throw new Error('Un paso «Repetir» necesita al menos un paso adentro.');
      salida.push({
        id,
        tipo: 'repetir',
        veces: entero(paso.veces == null ? 3 : paso.veces, 'La cantidad de repeticiones', 1, MAX_REPETICIONES),
        pasos
      });
      continue;
    }

    salida.push({ id, tipo: 'terminar' });
  }
  return salida;
}

function revisarVariables(lista, definidas) {
  for (const paso of lista) {
    const textos = paso.tipo === 'decir' || paso.tipo === 'preguntar' ? [paso.texto] : [];
    for (const texto of textos) {
      RE_PLACEHOLDER.lastIndex = 0;
      let encontrado;
      while ((encontrado = RE_PLACEHOLDER.exec(texto)) !== null) {
        if (!definidas.has(encontrado[1])) {
          throw new Error(`Uso la variable «{${encontrado[1]}}» en un mensaje, pero no la guardo en ningún paso.`);
        }
      }
    }
    if (paso.tipo === 'si') {
      revisarVariables(paso.entonces, definidas);
      revisarVariables(paso.siNo, definidas);
    }
    if (paso.tipo === 'repetir') revisarVariables(paso.pasos, definidas);
  }
}

export function normalizarPasos(pasos) {
  const definidas = new Set();
  const ids = new Set();
  const contador = { total: 0 };
  const normalizados = normalizarLista(pasos, 0, definidas, ids, contador);
  if (!normalizados.length) throw new Error('La receta necesita al menos un paso.');
  revisarVariables(normalizados, definidas);
  return normalizados;
}

export function normalizarReceta(datos) {
  if (!esObjeto(datos)) throw new Error('Me llegó una receta vacía.');
  const nombre = String(datos.nombre || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!nombre) throw new Error('Me falta el nombre de la receta.');
  if (nombre.length > 30) throw new Error('El nombre de la receta no puede pasar de 30 caracteres.');
  const titulo = String(datos.titulo == null ? '' : datos.titulo).trim().slice(0, 60);
  const pasos = normalizarPasos(datos.pasos);
  return { nombre, titulo, pasos };
}

export function contarPasos(lista) {
  let total = 0;
  for (const paso of lista || []) {
    total++;
    if (paso.tipo === 'si') total += contarPasos(paso.entonces) + contarPasos(paso.siNo);
    if (paso.tipo === 'repetir') total += contarPasos(paso.pasos);
  }
  return total;
}

export function compilarReceta(pasos) {
  const programa = [];
  const emitir = (lista) => {
    for (const paso of lista) {
      if (paso.tipo === 'decir') {
        programa.push({ op: 'decir', pasoId: paso.id, texto: paso.texto, mencion: paso.mencion });
        continue;
      }
      if (paso.tipo === 'guardar') {
        programa.push({ ...paso, op: 'guardar' });
        continue;
      }
      if (paso.tipo === 'preguntar') {
        programa.push({ op: 'preguntar', pasoId: paso.id, variable: paso.variable, texto: paso.texto, espera: paso.espera });
        continue;
      }
      if (paso.tipo === 'terminar') {
        programa.push({ op: 'terminar', pasoId: paso.id });
        continue;
      }
      if (paso.tipo === 'si') {
        const salto = {
          op: 'siNo',
          pasoId: paso.id,
          condicion: {
            variable: paso.variable,
            operador: paso.operador,
            contra: paso.contra,
            variableContra: paso.variableContra,
            valor: paso.valor
          },
          destino: 0
        };
        programa.push(salto);
        emitir(paso.entonces);
        const fin = { op: 'saltar', pasoId: paso.id, destino: 0 };
        programa.push(fin);
        salto.destino = programa.length;
        emitir(paso.siNo);
        fin.destino = programa.length;
        continue;
      }
      if (paso.tipo === 'repetir') {
        programa.push({ op: 'prepararRepeticion', pasoId: paso.id, veces: paso.veces });
        const inicio = programa.length;
        emitir(paso.pasos);
        programa.push({ op: 'finRepeticion', pasoId: paso.id, veces: paso.veces, inicio });
      }
    }
  };
  emitir(pasos);
  return programa;
}

export function interpolar(texto, variables) {
  return String(texto == null ? '' : texto).replace(RE_PLACEHOLDER, (original, nombre) => {
    if (!Object.prototype.hasOwnProperty.call(variables, nombre)) return original;
    return String(variables[nombre] == null ? '' : variables[nombre]);
  });
}

function ambosNumeros(a, b) {
  const sa = String(a == null ? '' : a).trim();
  const sb = String(b == null ? '' : b).trim();
  if (!sa || !sb) return false;
  return Number.isFinite(Number(sa)) && Number.isFinite(Number(sb));
}

export function comparar(condicion, variables) {
  const a = variables[condicion.variable];
  const b = condicion.contra === 'variable' ? variables[condicion.variableContra] : condicion.valor;
  const sa = String(a == null ? '' : a).trim().toLowerCase();
  const sb = String(b == null ? '' : b).trim().toLowerCase();
  if (condicion.operador === 'igual') return ambosNumeros(a, b) ? Number(a) === Number(b) : sa === sb;
  if (condicion.operador === 'distinto') return ambosNumeros(a, b) ? Number(a) !== Number(b) : sa !== sb;
  if (condicion.operador === 'mayor') return Number(a) > Number(b);
  if (condicion.operador === 'menor') return Number(a) < Number(b);
  if (condicion.operador === 'contiene') return sa.includes(sb);
  return false;
}

function aleatorio(desde, hasta) {
  return Math.floor(Math.random() * (hasta - desde + 1)) + desde;
}

function aplicarGuardar(variables, instruccion, azar) {
  if (instruccion.modo === 'fijo') {
    variables[instruccion.variable] = String(instruccion.valor == null ? '' : instruccion.valor);
    return;
  }
  if (instruccion.modo === 'azar') {
    const funcion = typeof azar === 'function' ? azar : aleatorio;
    variables[instruccion.variable] = funcion(instruccion.desde, instruccion.hasta);
    return;
  }
  const anterior = Number(variables[instruccion.variable]);
  const base = Number.isFinite(anterior) ? anterior : 0;
  variables[instruccion.variable] = instruccion.modo === 'sumar'
    ? base + instruccion.numero
    : base - instruccion.numero;
}

export async function correrPrograma(programa, estado, manejar, opciones = {}) {
  estado.ejecutados = 0;
  while (estado.pc < programa.length) {
    if (estado.ejecutados >= MAX_EJECUCIONES) return { pausado: false, termino: false, agotado: true };
    const instruccion = programa[estado.pc];
    estado.ejecutados++;

    if (instruccion.op === 'decir') {
      estado.pc++;
      await manejar({
        tipo: 'decir',
        pasoId: instruccion.pasoId,
        texto: interpolar(instruccion.texto, estado.variables),
        mencion: instruccion.mencion
      });
      continue;
    }
    if (instruccion.op === 'guardar') {
      aplicarGuardar(estado.variables, instruccion, opciones.azar);
      estado.pc++;
      continue;
    }
    if (instruccion.op === 'preguntar') {
      const efecto = {
        tipo: 'preguntar',
        pasoId: instruccion.pasoId,
        variable: instruccion.variable,
        texto: interpolar(instruccion.texto, estado.variables),
        espera: instruccion.espera,
        mencion: 'ninguna'
      };
      const respuesta = await manejar(efecto);
      if (respuesta && respuesta.pausa) return { pausado: true, termino: false, efecto };
      estado.variables[instruccion.variable] = respuesta && respuesta.respuesta != null ? String(respuesta.respuesta) : '';
      estado.pc++;
      continue;
    }
    if (instruccion.op === 'siNo') {
      if (comparar(instruccion.condicion, estado.variables)) estado.pc++;
      else estado.pc = instruccion.destino;
      continue;
    }
    if (instruccion.op === 'saltar') {
      estado.pc = instruccion.destino;
      continue;
    }
    if (instruccion.op === 'prepararRepeticion') {
      estado.contadores[instruccion.pasoId] = 0;
      estado.pc++;
      continue;
    }
    if (instruccion.op === 'finRepeticion') {
      const vuelta = (estado.contadores[instruccion.pasoId] || 0) + 1;
      estado.contadores[instruccion.pasoId] = vuelta;
      if (vuelta < instruccion.veces) estado.pc = instruccion.inicio;
      else estado.pc++;
      continue;
    }
    if (instruccion.op === 'terminar') {
      return { pausado: false, termino: true };
    }
    estado.pc++;
  }
  return { pausado: false, termino: true };
}

export async function simularReceta(pasos, opciones = {}) {
  const normalizados = normalizarPasos(pasos);
  const programa = compilarReceta(normalizados);
  const entradas = Array.isArray(opciones.entradas) ? opciones.entradas.map((entrada) => String(entrada)) : [];
  const estado = { pc: 0, variables: {}, contadores: {}, ejecutados: 0 };
  const acciones = [];
  let indice = 0;

  const manejar = async (efecto) => {
    if (efecto.tipo === 'decir') {
      acciones.push({ tipo: 'bot', pasoId: efecto.pasoId, texto: efecto.texto, mencion: efecto.mencion });
      return;
    }
    acciones.push({ tipo: 'bot', pasoId: efecto.pasoId, texto: efecto.texto, mencion: 'ninguna', pregunta: true });
    const hayRespuesta = indice < entradas.length;
    const respuesta = hayRespuesta ? entradas[indice++] : '';
    acciones.push({ tipo: 'entrada', pasoId: efecto.pasoId, texto: respuesta, vence: !hayRespuesta });
    return { respuesta };
  };

  const resultado = await correrPrograma(programa, estado, manejar, { azar: opciones.azar });
  acciones.push({ tipo: 'fin', agotado: !!resultado.agotado });
  return { ok: true, acciones, variables: estado.variables, agotado: !!resultado.agotado };
}
