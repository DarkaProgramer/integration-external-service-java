/// Catálogos del formulario de registro. Son listas de referencia para elegir (no datos de pagos):
/// cada selector tiene además "Otro (escribir)…" para lo que no aparezca.
class CatalogosRegistro {
  CatalogosRegistro._();

  static const estadosCiviles = ['Soltero', 'Casado', 'Divorciado', 'Viudo', 'Unión libre'];

  static const nacionalidades = [
    'Mexicana', 'Estadounidense', 'Guatemalteca', 'Hondureña', 'Salvadoreña', 'Colombiana', 'Venezolana',
    'Cubana', 'Argentina', 'Española', 'Canadiense', 'Peruana', 'Chilena',
  ];

  /// Ocupaciones (basadas en los grupos del SINCO de INEGI, con nombres de uso común).
  static const ocupaciones = [
    'Empleado(a)',
    'Estudiante',
    'Comerciante',
    'Profesionista independiente',
    'Empresario(a)',
    'Servidor(a) público(a)',
    'Docente',
    'Ingeniero(a)',
    'Desarrollador(a) de software',
    'Médico(a)',
    'Enfermero(a)',
    'Abogado(a)',
    'Contador(a)',
    'Administrador(a)',
    'Arquitecto(a)',
    'Técnico(a)',
    'Obrero(a)',
    'Chofer / transportista',
    'Agricultor(a)',
    'Ama(o) de casa',
    'Jubilado(a) / pensionado(a)',
    'Militar',
    'Policía',
    'Vendedor(a)',
    'Diseñador(a)',
    'Mesero(a) / cocinero(a)',
    'Trabajador(a) del hogar',
    'Desempleado(a)',
  ];

  /// Empresas grandes en México y opciones genéricas. "Otro (escribir)…" permite cualquier otra.
  static const empresas = [
    'Negocio propio',
    'Independiente / sin empresa',
    'Gobierno federal',
    'Gobierno estatal o municipal',
    'Escuela o universidad',
    'Walmart de México',
    'FEMSA / OXXO',
    'América Móvil / Telcel',
    'Telmex',
    'Pemex',
    'CFE',
    'IMSS',
    'ISSSTE',
    'Grupo Bimbo',
    'Grupo Modelo',
    'Cemex',
    'Grupo Salinas / Elektra',
    'Liverpool',
    'Coppel',
    'Soriana',
    'Chedraui',
    'BBVA México',
    'Banorte',
    'Santander México',
    'Citibanamex',
    'Grupo Televisa',
    'TV Azteca',
    'Mercado Libre',
    'Amazon México',
    'Grupo Lala',
    'Grupo Herdez',
    'Volkswagen de México',
    'General Motors de México',
    'Nissan Mexicana',
    'Hasani',
  ];
}

/// Rango de ingreso mensual. El backend guarda un número (`ingresoMensual`), así que se envía [valor]:
/// el límite superior del rango (o el inferior en el último, que no tiene tope). Así ambas apps mandan lo mismo.
class RangoIngreso {
  const RangoIngreso(this.id, this.etiqueta, this.valor);

  final String id;
  final String etiqueta;
  final double valor;

  static const todos = [
    RangoIngreso('R1', 'Menos de \$5,000', 5000),
    RangoIngreso('R2', '\$5,000 a \$10,000', 10000),
    RangoIngreso('R3', '\$10,001 a \$20,000', 20000),
    RangoIngreso('R4', '\$20,001 a \$35,000', 35000),
    RangoIngreso('R5', '\$35,001 a \$50,000', 50000),
    RangoIngreso('R6', '\$50,001 a \$80,000', 80000),
    RangoIngreso('R7', '\$80,001 a \$120,000', 120000),
    RangoIngreso('R8', 'Más de \$120,000', 120001),
  ];

  static RangoIngreso? porId(String? id) {
    for (final r in todos) {
      if (r.id == id) return r;
    }
    return null;
  }
}
