import { HttpInterceptorFn } from '@angular/common/http';
import { environment } from '../../environments/environment';

export const authInterceptor: HttpInterceptorFn = (req, next) => {

  const apiUrl = environment.apiUrl.replace(/\/+$/, '');

  if (!req.url.startsWith(apiUrl + '/')) {
    return next(req);
  }

  if (req.url === apiUrl + '/usuarios/login') {
    return next(req);
  }

  const sesionGuardada = localStorage.getItem('sesion_activa');

  if (!sesionGuardada) {
    return next(req);
  }

  try {
    const sesion = JSON.parse(sesionGuardada);
    const token = sesion.access_token;

    if (token) {
      req = req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`
        }
      });
    }
  } catch {
    return next(req);
  }

  return next(req);
};