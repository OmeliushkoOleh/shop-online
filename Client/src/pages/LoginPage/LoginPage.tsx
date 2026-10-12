import { Link } from "react-router-dom";
import "./LoginPage.css";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useForm } from "react-hook-form";
import { LockFill, CaretRight, EnvelopeAtFill } from "react-bootstrap-icons";
import { useAuthStore } from "../../store/authStore";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

const svgColor = "black";

const registerSchema = z.object({
  email: z.string().min(1, "emailRequired").email("invalidEmail"),
  password: z
    .string()
    .min(6, "passwordMinLength")
    .regex(/[A-Z]/, "passwordUppercase")
    .regex(/[0-9]/, "passwordNumber"),
});

const LoginPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  // 2. Инициализируем хук формы и связываем его с Zod схемой
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const signIn = useAuthStore((state) => state.signIn);

  const onSubmit = async (data: { email: string; password: string }) => {
    try {
      const res = await signIn(data.email, data.password);
      console.log("успешный вход:", res.user);

      navigate("/");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Неизвестная ошибка";
      console.error("Ошибка входа:", message);
    }
  };

  return (
    <div className="login-page">
      <form className="reg-form" onSubmit={handleSubmit(onSubmit)} style={{}}>
        <h2>{t("signIn")}</h2>
        <Link className="link" to="/register">
          <div className="caret-right-div">
            {t("toRegistration")}
            <CaretRight size={25} color={svgColor} />
          </div>
        </Link>

        <div className="row-div">
          <div className="input-title">{t("yourEmail")}</div>
          <div className="input-div">
            <span></span>
            <input
              {...register("email")}
              type="email"
              placeholder={t("emailPlaceholder")}
              autoComplete="email"
            />
          </div>
          {errors.email && <p>{t(errors.email.message ?? "")}</p>}
        </div>

        {/* Поле Пароль */}
        <div className="row-div">
          <div className="input-title">{t("password")}</div>
          <div className="input-div">
            <span></span>
            <input
              {...register("password")}
              type="password"
              placeholder={t("passwordPlaceholder")}
              autoComplete="current-password"
            />
          </div>
          {errors.password && <p>{t(errors.password.message ?? "")}</p>}
        </div>

        <button type="submit" className="submit-button" disabled={isSubmitting}>
          {t("signIn")}
        </button>
      </form>
    </div>
  );
};

export default LoginPage;
