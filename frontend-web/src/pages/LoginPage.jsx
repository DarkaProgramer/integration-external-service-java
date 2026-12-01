import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import AuthLayout from './AuthLayout';
import Field from '../components/Field';
import Button from '../components/Button';
import Alert, { ErrorApi } from '../components/Alert';
import { reglas, validadores, validar } from '../utils/validacion';
import { primerInvalido } from '../utils/validacionEnVivo';
import { useValidacionEnVivo } from '../hooks/useValidacionEnVivo';

const ESQUEMA = {
  // En el login solo se revisa el formato (el dominio se revisa al registrarse), igual que la app móvil
  correo: [validadores.correoFormato()],
  password: [reglas.requerido('La contraseña es obligatoria')],
};
const validarTodo = (valores) => validar(valores, ESQUEMA);

export default function LoginPage() {
  const { login, aviso } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [valores, setValores] = useState({ correo: '', password: '' });
  const { errores, todos, tocar } = useValidacionEnVivo(valores, validarTodo);
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const cambiar = (e) => {
    const { name, value } = e.target;
    setValores((v) => ({ ...v, [name]: value }));
    tocar(name);
  };
  const salir = (e) => tocar(e.target.name);

  const enviar = async (e) => {
    e.preventDefault();
    // De uno en uno: se marca y enfoca solo el primer campo con error
    const campo = primerInvalido(todos, Object.keys(ESQUEMA));
    if (campo) {
      tocar(campo);
      e.currentTarget.querySelector(`[name="${campo}"]`)?.focus();
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      await login(valores.correo.trim(), valores.password);
      navigate(location.state?.desde || '/', { replace: true });
    } catch (err) {
      setError(err);
      setEnviando(false);
    }
  };

  return (
    <AuthLayout titulo="Inicia sesión" subtitulo="Entra con tu correo y contraseña.">
      {aviso && !error && <Alert tipo="aviso">{aviso}</Alert>}
      {location.state?.registrado && <Alert tipo="exito">Cuenta creada. Ya puedes iniciar sesión.</Alert>}
      <ErrorApi error={error} />
      <form onSubmit={enviar} noValidate className="formulario">
        <Field label="Correo electrónico" name="correo" type="email" inputMode="email" autoComplete="email" autoFocus maxLength={100}
          value={valores.correo} onChange={cambiar} onBlur={salir} error={errores.correo} />
        <Field label="Contraseña" name="password" type="password" autoComplete="current-password" value={valores.password}
          onChange={cambiar} onBlur={salir} error={errores.password} />
        <Button type="submit" bloque cargando={enviando}>Entrar</Button>
      </form>
      <p className="texto-centro">¿No tienes cuenta? <Link to="/registro">Regístrate</Link></p>
    </AuthLayout>
  );
}
