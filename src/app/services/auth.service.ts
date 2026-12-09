import { environment } from '../../environments/environment';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';


// Estructura del JSON que devuelve el Login
export interface SesionUsuario {
  mensaje: string;
  id_usuario: number;
  usuario: string;
  rol: string;
  estado: string;
  primer_ingreso: boolean;
  access_token: string;
  token_type: string;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  // URLs de tus endpoints
  private urlLogin = `${environment.apiUrl}/usuarios/login`;
  private urlPanel = `${environment.apiUrl}/consultas/panel`;
  private urlCompletar = `${environment.apiUrl}/usuarios/completar-registro`;
  private urlPreCrear = `${environment.apiUrl}/usuarios/pre-crear`;
  private urlPersonas = `${environment.apiUrl}/personas`;
  private urlAutorizaciones = `${environment.apiUrl}/autorizaciones`;
  private urlValoracion = `${environment.apiUrl}/valoracion`;

  // Variable en memoria donde queda almacenada la sesión
  public sesionActual: SesionUsuario | null = null;

  constructor(private http: HttpClient) {
    // Al iniciar, recupera la sesión si ya existía en el navegador
    const sesionGuardada = localStorage.getItem('sesion_activa');
    if (sesionGuardada) {
      this.sesionActual = JSON.parse(sesionGuardada);
    }
  }

  crearPersona(datosPersona: any): Observable<any> {
      return this.http.post(this.urlPersonas, datosPersona);
    }
    crearAutorizacion(datosAutorizacion: any): Observable<any> {
    return this.http.post(this.urlAutorizaciones, datosAutorizacion);
  }
  
  crearValoracion(datos: any): Observable<any> {
    return this.http.post(this.urlValoracion, datos);
  }

  // En AuthService:
    preCrearUsuario(datos: { Usuario: string; Contrasena: string; PermisosRol: string }): Observable<any> {
      return this.http.post(this.urlPreCrear, datos);
    }

  /**
   * 1. Realiza la autenticación y guarda la respuesta
   */
  iniciarSesion(credenciales: { Usuario: string; Contrasena: string }): Observable<SesionUsuario> {
    return this.http.post<SesionUsuario>(this.urlLogin, credenciales).pipe(
      tap((respuesta: SesionUsuario) => {
        // Guardamos en la variable de la clase
        this.sesionActual = respuesta;
        // Guardamos en localStorage para no perder la sesión al recargar la página
        localStorage.setItem('sesion_activa', JSON.stringify(respuesta));
      })
    );
  }

  // 2. AQUÍ VA EL MÉTODO: Completar Registro
  completarRegistro(datos: {
    Usuario: string;
    NombreCompleto: string;
    CorreoInstitucional: string;
    NuevaContrasena: string;
    Profesion?: string;
  }): Observable<any> {
    // Si en FastAPI lo dejaste con @router.put, usa this.http.put; si le pusiste @router.post, usa this.http.post
    return this.http.put(this.urlCompletar, datos);
  }

  /**
   * 3. Función que toma el JSON guardado y lo envía al endpoint del panel
   */

obtenerDatosPanel(datosSesion?: SesionUsuario | null): Observable<any> {
  const sesionRecuperada = datosSesion || this.sesionActual || JSON.parse(localStorage.getItem('sesion_activa') || '{}');
  return this.http.post<any>(this.urlPanel, sesionRecuperada);
}

// Agrega este método dentro de la clase AuthService:
actualizarEstadoPersona(personaId: number, nuevoEstado: string, rolUsuario: string): Observable<any> {
  return this.http.patch(`${environment.apiUrl}/personas/${personaId}/estado`, {
    Estado: nuevoEstado,
    RolUsuario: rolUsuario
  });
}

// 1. Obtener coordenadas del navegador
  obtenerCoordenadas(): Promise<string> {
    return new Promise((resolve) => {
      if (typeof window !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const lat = pos.coords.latitude.toFixed(6);
            const lng = pos.coords.longitude.toFixed(6);
            resolve(`${lat}, ${lng}`);
          },
          () => resolve('GPS No Autorizado')
        );
      } else {
        resolve('GPS No Soportado');
      }
    });
  }

  // 2. Registrar evento en la tabla TRAZABILIDAD_AUDITORIA
  async registrarAccionAuditoria(accion: string, tabla: string, detalleExtra?: string): Promise<void> {
    const ubicacion = await this.obtenerCoordenadas();

    // Priorizar el id_usuario numérico de la sesión para la columna int de SQL Server
    const idUsuario = this.sesionActual?.id_usuario || null;

    const payload = {
      UsuarioId: idUsuario,
      AccionRealizada: accion,
      TablaAfectada: tabla,
      UbicacionGeo: ubicacion,
      Dispositivo: detalleExtra || (typeof navigator !== 'undefined' ? navigator.userAgent : 'Web')
    };

    this.http.post(`${environment.apiUrl}/trazabilidad`, payload).subscribe({
      next: () => console.log(`🔒 Auditoría registrada: ${accion}`),
      error: (err) => console.error('Error al registrar auditoría:', err)
    });
  }

  /**
   * 4. Limpiar sesión (Cerrar sesión)
   */
  cerrarSesion(): void {
    this.sesionActual = null;
    localStorage.removeItem('sesion_activa');
  }

  // Subir foto (desde cámara web o archivo) -> retorna la URL para guardar en BD
  subirFotoPersona(archivo: File | Blob, nombreArchivo: string = 'foto.jpg'): Observable<{ url: string }> {
    const formData = new FormData();
    formData.append('file', archivo, nombreArchivo);
    return this.http.post<{ url: string }>(`${environment.apiUrl}/archivos/subir-foto`, formData);
  }

  // Subir PDF o documento soporte -> retorna la URL para guardar en BD
  subirDocumentoPdf(archivo: File): Observable<{ url: string }> {
    const formData = new FormData();
    formData.append('file', archivo);
    return this.http.post<{ url: string }>(`${environment.apiUrl}/archivos/subir-documento`, formData);
  }

  actualizarDocumentoAutorizacion(personaId: number, urlPdf: string): Observable<any> {
    return this.http.patch(
      `${environment.apiUrl}/autorizaciones/persona/${personaId}/documento`,
      { UbicacionDocumentoFisico: urlPdf }
    );
  }
  
// Registrar documento PDF en la tabla DOCUMENTOS_PERSONAS (con trazabilidad)
  registrarDocumentoPersona(datos: {
    PersonaId: number;
    NombrePaciente: string;
    NombreArchivo: string;
    TipoDocumento?: string;
    UrlDocumento: string;
    SubidoPor?: string;
  }): Observable<any> {
    return this.http.post(`${environment.apiUrl}/documentos`, datos);
  }

  // Listar todos los documentos PDF de una persona
  obtenerDocumentosPersona(personaId: number): Observable<any> {
    return this.http.get(`${environment.apiUrl}/documentos/persona/${personaId}`);
  }

  descargarHojaVidaWord(personaId: number): Observable<Blob> {
    return this.http.get(`${environment.apiUrl}/exportar/hoja-vida/${personaId}`, {
      responseType: 'blob'
    });
  }

  descargarValoracionesWord(personaId: number): Observable<Blob> {
    return this.http.get(`${environment.apiUrl}/exportar/valoraciones/${personaId}`, {
      responseType: 'blob'
    });
  }

  generarIndicadorIA(personaId: number): Observable<any> {
    return this.http.post(`${environment.apiUrl}/indicadores/generar/${personaId}`, {});
  }
  
  listarUsuariosGestion(): Observable<any> {
    return this.http.get(`${environment.apiUrl}/usuarios/gestion`);
  }

  cambiarEstadoUsuario(usuarioId: number, estadoActivo: boolean): Observable<any> {
    return this.http.patch(`${environment.apiUrl}/usuarios/${usuarioId}/estado`, {
      EstadoActivo: estadoActivo,
      UsuarioResponsableId: this.sesionActual?.id_usuario || null
    });
  }


    // Visualizar fotografías y PDF almacenados en Azure
  urlVisualizacionArchivo(url: string | null | undefined): string {
    if (!url) return '';

    const patron = /^https:\/\/centrovidaramiriqui\.blob\.core\.windows\.net\/(alcaldia-fotos|alcaldia-documentos)\/([a-f0-9]{32}\.(jpg|jpeg|png|webp|pdf))$/;

    const resultado = url.match(patron);

    if (resultado) {
      const contenedor = resultado[1];
      const nombre = resultado[2];

      return `${environment.apiUrl}/archivos/ver/${contenedor}/${nombre}`;
    }

    return '';
  }

  obtenerUrlVisualizacion(
  url: string | null | undefined
): Observable<{ url: string }> {

  const endpoint = this.urlVisualizacionArchivo(url);

  return this.http.get<{ url: string }>(endpoint);
}


}