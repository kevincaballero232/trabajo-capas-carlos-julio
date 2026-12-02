# EduCRUD — Frontend de Gestión Académica

Frontend CRUD desarrollado con **HTML5, CSS3 y JavaScript puro (sin frameworks)** conectado al backend `json-server` en `C:\Users\Kevin\OneDrive\Desktop\bcrud\message.json`.

## Módulos incluidos

- **Panel Resumen**: métricas clave, promedio general, matrículas por curso, accesos rápidos y actividad reciente.
- **Programas** (`/programas`): código, nombre, nivel, duración en meses y estado.
- **Aprendices** (`/aprendices`): documento, nombres, apellidos, correo, teléfono, fecha de nacimiento, ciudad y estado.
- **Instructores** (`/instructores`): documento, nombres, apellidos, correo, especialidad y estado.
- **Cursos** (`/cursos`): nombre, descripción, horas, instructor asignado (`instructorId`) y estado.
- **Matrículas** (`/matriculas`): aprendiz (`aprendizId`), curso (`cursoId`), fecha de matrícula y estado.
- **Calificaciones** (`/calificaciones`): matrícula (`matriculaId`), nota (0.0 – 5.0), observación y fecha.

## Cómo ejecutarlo

### 1. Iniciar el backend (`bcrud`)
Abre una terminal en la carpeta del backend y ejecuta `json-server`:

```powershell
cd C:\Users\Kevin\OneDrive\Desktop\bcrud
npx json-server message.json
```

Por defecto la API quedará disponible en `http://localhost:3000`.

### 2. Abrir el frontend (`fcrud`)
Puedes abrir `index.html` directamente en tu navegador (doble clic) o servir la carpeta con un servidor local (por ejemplo VS Code Live Server o `npx serve .` dentro de `fcrud`).

Si ejecutas `json-server` en otro puerto (por ejemplo `npx json-server message.json -p 4000`), haz clic en **Configurar servidor** en la barra lateral para cambiar la URL base.
