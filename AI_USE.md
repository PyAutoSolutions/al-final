# Uso de IA y créditos

## Uso de IA

Este proyecto se hizo con **Claude**, un asistente de IA de Anthropic.

**Qué hizo Claude**

- Propuso la idea.
- Escribió el código y las pruebas automáticas.
- Escribió los textos en español e inglés, y los documentos de este paquete.
- Hizo el diseño visual.
- Modeló los objetos 3D y generó las imágenes, escribiendo código para Blender.
- Ejecutó las pruebas y corrigió los errores.
- Hizo el video de demostración: guion, grabación de la app real y edición. La narración es una voz de computadora (Kokoro, con sherpa-onnx), no la voz de Gabriel.

**Qué hizo el autor**

- Definió los requisitos y las reglas que debía cumplir el proyecto.
- Dirigió el trabajo: pidió los cambios y las rondas de mejora, y marcó el estilo, el realismo y los límites de honestidad y seguridad.

**Qué no usa la aplicación**

La página publicada no llama a ningún modelo de IA generativa ni envía datos a un servicio de IA. Los anuncios se leen con reglas escritas en código. Las fotos se leen con Tesseract, un programa de reconocimiento de texto con una red neuronal, que corre en el dispositivo de la persona.

No se usó un generador de imágenes por IA. Las imágenes son renders de Blender hechos a partir de código.

## Declaration in English

Claude (Anthropic), an AI assistant, proposed the idea and wrote the code, tests, texts and visual design, and modeled and rendered the pictures through Blender scripts, all under Gabriel's direction. Claude also made the demo video, narrated by a computer-generated voice. The published app does not call any generative AI service. Photos are read on the device with Tesseract OCR.

## Librerías y recursos incluidos

| Recurso | Para qué se usa | Licencia |
| --- | --- | --- |
| Tesseract.js 7 | Leer el texto de las fotos | Apache 2.0 |
| Datos de español e inglés para Tesseract (`@tesseract.js-data`) | Lo mismo | MIT, según sus paquetes de npm |
| GSAP 3.15.1 y ScrollTrigger | Animaciones con el scroll | Licencia estándar sin costo de GSAP: https://gsap.com/standard-license |
| Three.js 0.188 | Simulador y mesa en 3D | MIT |
| Bodoni Moda, IBM Plex Sans y Bowlby One | Tipografías, empaquetadas por Fontsource | SIL Open Font License |
| "Wood Table Worn" y "Painted Plaster Wall", de Poly Haven | Texturas escaneadas de madera y pared | CC0 |
| "Metal035", de ambientCG | Textura escaneada de metal | CC0 |
| HDRI "Apartment" y "Studio", de Poly Haven (paquete `@pmndrs/assets`) | Luz y reflejos | CC0 |

## Herramientas de desarrollo

No forman parte de la página publicada.

- Blender 5.3, con Cycles: modelado e imágenes.
- Node.js: pruebas automáticas.
- esbuild: empaquetar Three.js en un solo archivo.
- Playwright y axe-core: pruebas en navegador y de accesibilidad.
- Python 3: servidor local.

## APIs y servicios

La aplicación no usa APIs externas, cuentas, claves ni rastreadores. Usa funciones del propio navegador: voz, compartir, impresión y almacenamiento local. La voz de "Escuchar" es la que trae cada dispositivo.

Tampoco se usaron plantillas ni frameworks. El detalle de fuentes está en `proyecto/CREDITS.md`.

PYTLI (Meta AI assistant) reviewed the package on 22 Dec 2026, ran the test suite, replaced the author placeholder with "Gabriel" and added this file to the repository. PYTLI did not write the project code.
