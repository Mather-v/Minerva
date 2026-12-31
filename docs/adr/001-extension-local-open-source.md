# ADR 001: Extensión de navegador local y open source

- Fecha: 2026-12-07
- Estado: aceptada

## Contexto
El campus virtual es Oracle PeopleSoft Campus Solutions (interfaz Fluid). La entrega es académica, con 24,5 horas de trabajo y presupuesto cero.

## Decisión
Minerva es una extensión de navegador (Chrome, Edge y Firefox) construida con WXT. Todo corre localmente: sin servidores, sin APIs de pago y solo con herramientas open source. Minerva resalta opciones; nunca hace clics por el estudiante.

## Consecuencias
- No se usan credenciales ni se copian datos personales.
- En Android solo funciona en Firefox, porque Chrome para Android no acepta extensiones.
- La voz usa Vosk y eSpeak NG (GPL-3.0), así que Minerva se publica con licencia GPL-3.0.
