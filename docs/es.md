# SimpleFIN

Los saldos de sus cuentas bancarias en Gladys: el saldo y el saldo disponible de cada una de sus cuentas
(corriente, ahorro, tarjetas de crédito, préstamos…), leídos con [SimpleFIN Bridge](https://beta-bridge.simplefin.org),
el servicio que conecta miles de bancos, sobre todo en Estados Unidos y Canadá, por unos 1,50 $ al mes.

La integración solo lee saldos: nunca escribe en SimpleFIN, nunca pide los movimientos y nunca ve sus
credenciales bancarias (se quedan en SimpleFIN Bridge). Sin afiliación con SimpleFIN.

## Lo que obtiene

- Un **dispositivo por cuenta**: saldo, saldo disponible, moneda y fecha del saldo (tal como la fechó el
  banco), con el historial de los importes.
- Un **widget del panel**: las cuentas añadidas a Gladys, los totales por moneda y los mensajes de SimpleFIN.
- Dos **disparadores de escena**: el saldo disponible de una cuenta baja de un umbral; SimpleFIN indica un
  problema con una conexión bancaria (a menudo un acceso a renovar).
- Una **acción de escena**: leer los saldos, en una frase para enviar por mensaje o leer en voz alta.
- Un botón **Leer SimpleFIN ahora** en la configuración, para probar la conexión.

## Requisitos

- Gladys Assistant 5.1 o posterior, con acceso a internet (SimpleFIN Bridge es un servicio en línea).
- Una cuenta en [SimpleFIN Bridge](https://beta-bridge.simplefin.org) con al menos un banco conectado.

## Configuración

### Obtener un token de configuración

1. Inicie sesión en SimpleFIN Bridge y conecte allí sus bancos.
2. Cree un token de configuración (setup token) para una nueva conexión de aplicación: una línea larga de
   letras y cifras.
3. Péguelo en el campo **Token de configuración** de la integración y guarde.

Un token de configuración **solo se puede usar una vez**: Gladys lo cambia por un acceso privado (la «Access
URL») que guarda en su propio almacenamiento, nunca mostrado en la interfaz ni escrito en los registros. El
token queda gastado: volver a pegarlo no cambia nada. Para cambiar el acceso, cree un nuevo token en el Bridge
y péguelo. Si ya tiene una Access URL (de otra aplicación), puede pegarla en lugar de un token.

### Ajustes

- **Intervalo de lectura**: de cada hora a una vez al día (por defecto: cada 4 horas). SimpleFIN Bridge espera
  24 solicitudes al día como máximo y actualiza los bancos más o menos una vez al día: leer más a menudo no
  aporta nada nuevo.
- **Umbral de saldo bajo**: un importe, por ejemplo `500` o `1.000,50`. Vacío: el disparador de saldo bajo está
  desactivado. Se compara con el saldo disponible, en la moneda de cada cuenta.
- **Idioma de los nombres y mensajes**: idioma de los nombres de funciones, las frases de escena y el estado.

## Dispositivos

Tras la primera lectura, las cuentas aparecen en la pestaña **Descubrir**: añada las que desee. Cada
dispositivo de cuenta tiene:

| Función          | Contenido                                                                     |
| ---------------- | ----------------------------------------------------------------------------- |
| Saldo            | el saldo (negativo para una tarjeta de crédito o un préstamo que debe)        |
| Saldo disponible | lo que puede gastar; el saldo si el banco no da otra cifra                    |
| Moneda           | el código de la moneda (USD, CAD…) o el nombre de una moneda propia (millas…) |
| Fecha del saldo  | cuándo fechó el banco el saldo, en la zona horaria de Gladys                  |

Los importes en dólares estadounidenses, euros y libras llevan la unidad de Gladys; las demás monedas tienen
su código en el nombre de la función, por ejemplo «Saldo (CAD)». Solo los dispositivos añadidos reciben
valores, disparadores y un lugar en el widget. Renombrar una cuenta en Gladys la conserva.

## Widget del panel

**Saldos SimpleFIN**: una línea por cuenta añadida (el nombre dado en Gladys, el saldo y el saldo disponible
cuando difiere, una insignia «Bajo» por debajo del umbral), los totales por moneda cuando hay varias cuentas,
y la hora de la última lectura con los mensajes de SimpleFIN. Dos ajustes ocultan el saldo disponible y los
totales.

## Disparadores de escena

- **SimpleFIN: saldo por debajo del umbral**: el saldo disponible de una cuenta añadida baja del umbral de la
  configuración. Una vez por cruce: solo vuelve a activarse tras volver a subir por encima. La primera lectura
  de una cuenta es el punto de partida, no un evento. Variables: cuenta, saldo disponible, umbral, moneda y
  una frase lista. Filtro: la cuenta (opcional).
- **SimpleFIN: error de conexión bancaria**: SimpleFIN indica un problema con una conexión bancaria o con el
  acceso, típicamente un acceso bancario que debe renovarse en el Bridge. Una vez por problema mientras dure.
  Variables: conexión, código de error, mensaje de SimpleFIN y una frase lista.

## Acciones de escena

**SimpleFIN: leer los saldos**: los saldos disponibles de las cuentas añadidas a Gladys (o de una cuenta),
según la última lectura: nunca gasta una solicitud de la cuota. Salidas: la frase, el total (cuando todas las
cuentas comparten una moneda, si no 0) y su moneda.

## Ejemplos de escenas

- **Resumen de la mañana**: cada día a las 8, «SimpleFIN: leer los saldos», luego enviar la frase por Telegram.
- **Alerta de saldo bajo**: «SimpleFIN: saldo por debajo del umbral» en la cuenta corriente, luego una
  notificación con la frase.
- **Acceso bancario a renovar**: «SimpleFIN: error de conexión bancaria», luego un mensaje con la frase, para
  que los saldos no se queden parados sin aviso.

## Privacidad y datos

- La integración canjea el token de configuración (`POST` en la dirección de canje) y luego lee
  `GET <acceso>/accounts?version=2&balances-only=1`: solo saldos, nunca movimientos, por HTTPS con
  certificados verificados. Nunca escribe en SimpleFIN.
- Gladys guarda la Access URL en la configuración interna de la integración (nunca se muestra). En `/data`,
  la integración guarda la hora de sus solicitudes de las últimas 24 horas (la cuota sobrevive a un reinicio)
  y el estado de los disparadores (un hash de la cuenta, ningún importe).
- Los registros nunca contienen un importe, un nombre de cuenta o de banco, el token ni la Access URL, ni
  siquiera en modo debug.
- Sus saldos van de sus bancos a SimpleFIN Bridge y luego a Gladys: ningún otro servicio.

## Solución de problemas

- **«SimpleFIN rechazó el token de configuración»**: ya se usó (por Gladys o por otra aplicación), o alguien
  más lo canjeó. Desactívelo en el Bridge, como recomienda SimpleFIN, cree uno nuevo y péguelo.
- **«SimpleFIN rechazó el acceso»**: el acceso de Gladys se desactivó en el Bridge. Cree un nuevo token de
  configuración.
- **«SimpleFIN pide un pago»**: renueve su suscripción a SimpleFIN Bridge.
- **«El presupuesto diario de solicitudes está agotado»**: la integración cuenta sus propias solicitudes y
  nunca pasa de 24 en 24 horas, el límite de SimpleFIN (más allá, el Bridge puede desactivar el acceso).
  Espere: los últimos saldos se conservan.
- **Los saldos no cambian**: el Bridge actualiza la mayoría de los bancos una vez al día; mire la fecha del
  saldo. Un banco que pide un nuevo inicio de sesión muestra un mensaje en el widget y activa el disparador de
  error de conexión.
- Más detalles: ponga `LOG_LEVEL=debug` en la integración y lea sus registros.

## Límites

- Solo lectura, solo saldos: ni movimientos ni posiciones.
- Las monedas propias (millas, puntos) se muestran por el final de su dirección, sin conversión; los totales
  son por moneda.
- El widget muestra 8 cuentas como máximo (los totales las cuentan todas).
- Los saldos son tan recientes como el Bridge: normalmente una vez al día.
- Probada con la demo pública de SimpleFIN Bridge, no con una cuenta bancaria real: sus comentarios son
  bienvenidos.
- Sin afiliación con SimpleFIN.
