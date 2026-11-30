/**
 * Catálogos del formulario de registro (mismos que app_movil/lib/data/catalogos_registro.dart). Son listas de
 * referencia para elegir; cada selector tiene además "Otro (escribir)…" para lo que no aparezca.
 */
export const ESTADOS_CIVILES = ['Soltero', 'Casado', 'Divorciado', 'Viudo', 'Unión libre'];

export const NACIONALIDADES = [
  'Mexicana', 'Estadounidense', 'Guatemalteca', 'Hondureña', 'Salvadoreña', 'Colombiana', 'Venezolana',
  'Cubana', 'Argentina', 'Española', 'Canadiense', 'Peruana', 'Chilena',
];

/** Ocupaciones (basadas en los grupos del SINCO de INEGI, con nombres de uso común). */
export const OCUPACIONES = [
  'Empleado(a)', 'Estudiante', 'Comerciante', 'Profesionista independiente', 'Empresario(a)', 'Servidor(a) público(a)',
  'Docente', 'Ingeniero(a)', 'Desarrollador(a) de software', 'Médico(a)', 'Enfermero(a)', 'Abogado(a)', 'Contador(a)',
  'Administrador(a)', 'Arquitecto(a)', 'Técnico(a)', 'Obrero(a)', 'Chofer / transportista', 'Agricultor(a)',
  'Ama(o) de casa', 'Jubilado(a) / pensionado(a)', 'Militar', 'Policía', 'Vendedor(a)', 'Diseñador(a)',
  'Mesero(a) / cocinero(a)', 'Trabajador(a) del hogar', 'Desempleado(a)',
];

/** Empresas grandes en México y opciones genéricas. */
export const EMPRESAS = [
  'Negocio propio', 'Independiente / sin empresa', 'Gobierno federal', 'Gobierno estatal o municipal',
  'Escuela o universidad', 'Walmart de México', 'FEMSA / OXXO', 'América Móvil / Telcel', 'Telmex', 'Pemex', 'CFE',
  'IMSS', 'ISSSTE', 'Grupo Bimbo', 'Grupo Modelo', 'Cemex', 'Grupo Salinas / Elektra', 'Liverpool', 'Coppel',
  'Soriana', 'Chedraui', 'BBVA México', 'Banorte', 'Santander México', 'Citibanamex', 'Grupo Televisa', 'TV Azteca',
  'Mercado Libre', 'Amazon México', 'Grupo Lala', 'Grupo Herdez', 'Volkswagen de México', 'General Motors de México',
  'Nissan Mexicana', 'Hasani',
];

/**
 * Rango de ingreso mensual. El backend guarda un número (`ingresoMensual`), así que se envía `valor`: el límite
 * superior del rango (o el inferior en el último, que no tiene tope). Así web y app mandan lo mismo.
 */
export const RANGOS_INGRESO = [
  { id: 'R1', etiqueta: 'Menos de $5,000', valor: 5000 },
  { id: 'R2', etiqueta: '$5,000 a $10,000', valor: 10000 },
  { id: 'R3', etiqueta: '$10,001 a $20,000', valor: 20000 },
  { id: 'R4', etiqueta: '$20,001 a $35,000', valor: 35000 },
  { id: 'R5', etiqueta: '$35,001 a $50,000', valor: 50000 },
  { id: 'R6', etiqueta: '$50,001 a $80,000', valor: 80000 },
  { id: 'R7', etiqueta: '$80,001 a $120,000', valor: 120000 },
  { id: 'R8', etiqueta: 'Más de $120,000', valor: 120001 },
];

export const rangoPorId = (id) => RANGOS_INGRESO.find((r) => r.id === id) ?? null;
