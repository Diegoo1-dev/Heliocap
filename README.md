# Heliocap

Heliocap es un software de control y captura diseñado específicamente para la **astrofotografía solar**. Ofrece una interfaz moderna, limpia e intuitiva que elimina las configuraciones excesivamente complejas, permitiéndote concentrarte en fotografiar el Sol en cuestión de minutos.

## 🚀 Características Principales

* **Soporte Multicámara**: Compatibilidad nativa con cámaras **SVBONY**, **ZWO** y **Player One**, además de soporte para cámaras web genéricas (DirectShow/USB) y cámaras integradas mediante la plataforma **ASCOM**.
* **Monturas y GoTo Solar (Beta)**: Conexión con telescopios motorizados (vía ASCOM). Capacidad para calcular la posición del Sol, hacer *slew* automático y activar el trackeo solar.
* **Análisis en Vivo**: Histograma en tiempo real para evitar zonas quemadas, control de ROI (Región de Interés) dibujando un cuadro en pantalla y ajustes automáticos de exposición.
* **Formatos Estándar**: Exportación directa a **SER** y **MP4** (con soporte en camino para AVI y FITS), totalmente compatibles con programas de apilado como AutoStakkert!, PIPP y Registax.
* **Administrador de Archivos Integrado**: Revisa y gestiona tus vídeos capturados o fotogramas directamente desde la aplicación mediante un reproductor y un lightbox dedicados.

## 📥 Instalación

Heliocap se encuentra actualmente en fase **Alpha (v0.1.0)**. 

Puedes descargar el instalador para Windows (x64) directamente desde la [pestaña de Releases](https://github.com/Diegoo1-dev/Heliocap/releases) o desde la [web del proyecto](https://github.com/Diegoo1-dev/Heliocap).

### Requisitos mínimos:
* **Sistema Operativo:** Windows 10 (build 19044+) o Windows 11.
* **RAM:** 4 GB mínimo (8 GB recomendado).
* **Hardware:** Puerto USB 3.0 para aprovechar los FPS de las cámaras planetarias.
* **Software Adicional:** [ASCOM Platform 7](https://ascom-standards.org/) requerida únicamente si deseas conectar tu montura o usar cámaras vía driver ASCOM.

## 🛠️ Tecnologías

El proyecto es una aplicación de escritorio moderna construida sobre las siguientes tecnologías web:
* **Framework:** Electron (gestionado con `electron-vite` y empaquetado con `electron-builder`).
* **Frontend:** React 18 con TypeScript y TailwindCSS.
* **Gestión de Estado:** Zustand.
* **Otros:** Integración nativa con `ffmpeg-static` para codificación de vídeo y librerías astronómicas como `suncalc` para efemérides.

## 📄 Licencia

Consulta el archivo `LICENSE` en la raíz del proyecto para más detalles.
