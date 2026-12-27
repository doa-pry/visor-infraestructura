/* Visor de proyectos — edición corregida.
 * Compatible con el index.html original y data/*.json / data/*.geojson.
 * Rueda: desplazamiento vertical en el cronograma.
 * Ctrl + rueda: zoom temporal; en el mapa, zoom habitual.
 */
(() => {
    "use strict";

    const $ = id => document.getElementById(id);
    const el = {
        mapa: $("mapa"),
        cronograma: $("cronograma"),
        tabla: $("tablaDetalle"),
        seleccion: $("tituloSeleccion"),
        inicio: $("inicioResumen"),
        fin: $("finResumen"),
        inversion: $("inversionResumen"),
        todas: $("mostrarTodos"),
        archivo: $("archivoGeometria")
    };

    let map = null;
    let capa = null;
    let proyectos = [];
    let tareas = [];
    let timelineActual = null;
    let salida = null;
    let seleccionActual;
    const clave = v => String(v ?? "").trim();

    function escapar(v) {
        return String(v ?? "").replace(/[&<>"']/g, c => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;",
            '"': "&quot;", "'": "&#39;"
        })[c]);
    }

    function aviso(contenedor, mensaje, error = false) {
        contenedor.replaceChildren();
        const div = document.createElement("div");
        div.className = error ? "aviso-visor error" : "aviso-visor";
        div.setAttribute("role", error ? "alert" : "status");
        div.textContent = mensaje;
        contenedor.appendChild(div);
    }

    async function leerJSON(ruta) {
        const respuesta = await fetch(ruta, { cache: "no-cache" });
        if (!respuesta.ok) {
            throw new Error(ruta + " (HTTP " + respuesta.status + ")");
        }
        return respuesta.json();
    }

    function proyecto(id) {
        return proyectos.find(p => clave(p.id_proyecto) === clave(id));
    }

    function colorProyecto(f) {
        const c = proyecto(f?.properties?.id_proyecto)?.color;
        return typeof c === "string" && /^#[0-9a-f]{3,8}$/i.test(c) ? c : "#a66f45";
    }

    function estilo(f) {
        const color = colorProyecto(f);
        return { color, weight: 5, fillColor: color, fillOpacity: .35 };
    }

    function estiloPunto(f) {
        return {
            radius: 9, color: "#5a4030", weight: 2,
            fillColor: colorProyecto(f), fillOpacity: .95
        };
    }

    function restaurarCapa(layer, feature) {
        if (layer instanceof L.CircleMarker) {
            layer.setStyle(estiloPunto(feature));
            layer.setRadius(9);
        } else if (layer.setStyle && !layer.eachLayer) {
            layer.setStyle(estilo(feature));
        } else if (layer.eachLayer) {
            layer.eachLayer(child => restaurarCapa(child, feature));
        }
    }

    function restaurarEstilos() {
        if (!capa) return;
        capa.eachLayer(grupo => {
            if (grupo.eachLayer) {
                grupo.eachLayer(layer => restaurarCapa(layer, layer.feature));
            }
        });
    }

    function dibujar(geo) {
        if (!capa) return;
        if (!geo || !["FeatureCollection", "Feature"].includes(geo.type)) {
            throw new Error("El archivo debe contener entidades GeoJSON válidas.");
        }

        const nueva = L.geoJSON(geo, {
            style: estilo,
            pointToLayer: (f, latlng) => L.circleMarker(latlng, estiloPunto(f)),
            onEachFeature: (f, layer) => {
                const id = clave(f.properties?.id_proyecto);
                const p = proyecto(id);
                const nombre = p?.nombre || f.properties?.name ||
                    f.properties?.nombre || id || "Geometría sin ID";

                layer.bindPopup(
                    "<b>" + escapar(nombre) + "</b><br>" +
                    escapar(p?.descripcion || "")
                );

                layer.on("mouseover", () => {
                    clearTimeout(salida);
                    restaurarEstilos();
                    if (p) panel(id);
                    else panel(null);
                    if (layer.setStyle) layer.setStyle({ weight: 8, fillOpacity: .6 });
                });

                layer.on("mouseout", () => {
                    clearTimeout(salida);
                    salida = setTimeout(() => {
                        panel(null);
                        restaurarEstilos();
                    }, 220);
                });

                layer.on("click", () => {
                    clearTimeout(salida);
                    panel(p ? id : null);
                });
            }
        });

        clearTimeout(salida);
        capa.clearLayers();
        nueva.addTo(capa);
        restaurarEstilos();
        if (capa.getBounds().isValid()) {
            map.fitBounds(capa.getBounds(), { padding: [25, 25], maxZoom: 15 });
        }
    }

    function fechaValida(v) {
        return typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) &&
            Number.isFinite(Date.parse(v));
    }

    function cronograma(ps, tt) {
        // Destruir la instancia anterior ANTES de limpiar el contenedor.
        if (timelineActual) {
            timelineActual.destroy();
            timelineActual = null;
        }
        el.cronograma.replaceChildren();

        if (!window.vis || typeof window.vis.Timeline !== "function" ||
                typeof window.vis.DataSet !== "function") {
            aviso(el.cronograma,
                "No se cargó Vis Timeline. Revise la conexión al CDN y vuelva a cargar la página.",
                true);
            return;
        }

        const grupos = ps.map(p => ({
            id: clave(p.id_proyecto),
            content: escapar(p.nombre || p.id_proyecto)
        }));
        const items = tt.filter(t =>
            fechaValida(t.fecha_inicio) && fechaValida(t.fecha_fin) &&
            Date.parse(t.fecha_fin) >= Date.parse(t.fecha_inicio)
        ).map((t, i) => ({
            id: clave(t.id_tarea) || "tarea-" + i,
            group: clave(t.id_proyecto),
            content: escapar((t.tarea || "") + " · " + (t.avance_pct ?? "—") + "%"),
            start: t.fecha_inicio,
            end: t.fecha_fin
        }));

        if (!items.length) {
            aviso(el.cronograma, "No hay actividades con fechas válidas para mostrar.");
            return;
        }

        const alto = el.cronograma.clientHeight || 320;
        const opciones = {
            stack: true,
            orientation: "top",
            height: alto + "px",
            maxHeight: alto + "px",
            verticalScroll: true,
            horizontalScroll: true,
            zoomKey: "ctrlKey",
            locale: "es",
            margin: { item: 8, axis: 5 }
        };

        timelineActual = new window.vis.Timeline(
            el.cronograma,
            new window.vis.DataSet(items),
            new window.vis.DataSet(grupos),
            opciones
        );
        timelineActual.fit();
    }

    function tablaDetalle(tt) {
        const columnas = ["Proyecto", "Fase", "Tarea", "Inicio", "Fin", "Responsable", "Avance"];
        const encabezado = columnas.map(t => "<th scope=\"col\">" + t + "</th>").join("");
        const filas = tt.map(t => {
            const campos = [
                t.id_proyecto, t.fase, t.tarea, t.fecha_inicio,
                t.fecha_fin, t.responsable,
                t.avance_pct == null ? "—" : t.avance_pct + "%"
            ];
            return "<tr>" + campos.map(v => "<td>" + escapar(v) + "</td>").join("") + "</tr>";
        }).join("");

        el.tabla.innerHTML = '<table class="detalle"><thead><tr>' +
            encabezado + "</tr></thead><tbody>" +
            (filas || '<tr><td colspan="7">No hay actividades registradas.</td></tr>') +
            "</tbody></table>";
    }

    function inversion(ps) {
        const totales = new Map();
        for (const p of ps) {
            const moneda = clave(p.moneda) || "Sin moneda";
            const monto = Number(p.inversion_estimada);
            if (p.inversion_estimada == null || p.inversion_estimada === "" ||
                    !Number.isFinite(monto)) continue;
            totales.set(moneda, (totales.get(moneda) || 0) + monto);
        }
        return [...totales].map(([moneda, monto]) =>
            moneda + " " + monto.toLocaleString("es-PY")).join(" | ") || "—";
    }

    function panel(id, forzar = false) {
        const seleccionado = id ? proyecto(id) : null;
        const nuevaSeleccion = seleccionado ? clave(seleccionado.id_proyecto) : null;
        if (!forzar && seleccionActual === nuevaSeleccion) return;
        seleccionActual = nuevaSeleccion;

        const ps = seleccionado ? [seleccionado] : proyectos;
        const ids = new Set(ps.map(p => clave(p.id_proyecto)));
        const tt = tareas.filter(t => ids.has(clave(t.id_proyecto)));

        el.seleccion.textContent = seleccionado ? (seleccionado.nombre || nuevaSeleccion) : "Todas las obras";
        el.inicio.textContent = ps.map(p => p.fecha_inicio).filter(fechaValida).sort()[0] || "—";
        el.fin.textContent = ps.map(p => p.fecha_fin).filter(fechaValida).sort().slice(-1)[0] || "—";
        el.inversion.textContent = inversion(ps);

        // La tabla sigue funcionando aunque el componente gráfico falle.
        tablaDetalle(tt);
        try {
            cronograma(ps, tt);
        } catch (e) {
            console.error("Error del cronograma:", e);
            aviso(el.cronograma, "No se pudo dibujar el cronograma: " + e.message, true);
        }
    }

    async function cargarArchivo(e) {
        const f = e.target.files?.[0];
        if (!f) return;
        try {
            if (!map) throw new Error("El mapa todavía no está disponible.");
            const ext = f.name.split(".").pop().toLowerCase();
            let geo;
            if (ext === "geojson" || ext === "json") {
                geo = JSON.parse(await f.text());
            } else if (ext === "kml" || ext === "kmz") {
                if (!window.toGeoJSON?.kml) throw new Error("No se cargó la biblioteca toGeoJSON.");
                let kml;
                if (ext === "kml") {
                    kml = await f.text();
                } else {
                    if (!window.JSZip) throw new Error("No se cargó la biblioteca JSZip.");
                    const zip = await window.JSZip.loadAsync(f);
                    const nombres = Object.keys(zip.files).filter(n =>
                        !zip.files[n].dir && n.toLowerCase().endsWith(".kml"));
                    const nombre = nombres.find(n => n.toLowerCase() === "doc.kml") || nombres[0];
                    if (!nombre) throw new Error("El KMZ no contiene un archivo KML.");
                    kml = await zip.files[nombre].async("text");
                }
                const xml = new DOMParser().parseFromString(kml, "text/xml");
                if (xml.querySelector("parsererror")) throw new Error("El KML no es válido.");
                geo = window.toGeoJSON.kml(xml);
            } else {
                throw new Error("Formato no admitido.");
            }
            dibujar(geo);
            panel(null, true);
        } catch (error) {
            alert("No se pudo cargar la geometría: " + error.message);
            console.error(error);
        } finally {
            e.target.value = "";
        }
    }

    function iniciarMapa() {
        if (!window.L || typeof window.L.map !== "function") {
            aviso(el.mapa, "No se cargó Leaflet. Revise la conexión al CDN y recargue la página.", true);
            return;
        }
        map = L.map(el.mapa).setView([-25.50, -54.61], 12);
        // Se conserva el mapa base original para no modificar el proveedor.
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        }).addTo(map);
        capa = L.featureGroup().addTo(map);
        if (window.ResizeObserver) {
            const observador = new ResizeObserver(() => map.invalidateSize({ pan: false }));
            observador.observe(el.mapa);
        }
    }

    async function iniciar() {
        try {
            iniciarMapa();
        } catch (e) {
            console.error("Error de Leaflet:", e);
            aviso(el.mapa, "No se pudo iniciar el mapa: " + e.message, true);
            map = null;
        }

        try {
            const [p, t] = await Promise.all([
                leerJSON("data/proyectos.json"),
                leerJSON("data/cronograma.json")
            ]);
            if (!Array.isArray(p) || !Array.isArray(t)) {
                throw new Error("proyectos.json y cronograma.json deben contener listas.");
            }
            proyectos = p;
            tareas = t;
            panel(null, true);
        } catch (e) {
            console.error("Error al cargar proyectos y tareas:", e);
            aviso(el.cronograma, "No se pudieron leer los datos: " + e.message +
                ". Verifique las rutas y los nombres de los archivos en GitHub.", true);
        }

        if (map) {
            try {
                dibujar(await leerJSON("data/proyectos.geojson"));
            } catch (e) {
                console.error("Error al cargar las geometrías:", e);
                tablaDetalle(tareas);
                const msg = document.createElement("p");
                msg.className = "aviso-visor error";
                msg.textContent = "No se pudo cargar data/proyectos.geojson: " + e.message;
                el.tabla.prepend(msg);
            }
        }
    }

    el.todas.addEventListener("click", () => {
        clearTimeout(salida);
        panel(null, true);
        restaurarEstilos();
        if (capa && capa.getBounds().isValid()) {
            map.fitBounds(capa.getBounds(), { padding: [25, 25], maxZoom: 15 });
        }
    });
    el.archivo.addEventListener("change", cargarArchivo);

    iniciar();
})();
