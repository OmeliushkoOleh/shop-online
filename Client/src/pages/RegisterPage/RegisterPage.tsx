import "./RegisterPage.css";
import { Link } from "react-router-dom";
import { useNavigate } from "react-router-dom";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import PhoneInput, { isValidPhoneNumber } from "react-phone-number-input";
import "react-phone-number-input/style.css";
import { useAuthStore } from "../../store/authStore";
import {
  TelephoneFill,
  PersonFill,
  EnvelopeAtFill,
  LockFill,
  CaretRight,
} from "react-bootstrap-icons";
import { useTranslation } from "react-i18next";

const svgColor = "black";
const registerSchema = z.object({
  name: z.string().min(2, "nameMinLength"),

  email: z.string().min(1, "emailRequired").email("invalidEmail"),

  phone: z
    .string()
    .min(1, "phoneRequired")
    .refine((val) => isValidPhoneNumber(val), {
      message: "invalidPhone",
    }),

  password: z
    .string()
    .min(6, "passwordMinLength")
    .regex(/[A-Z]/, "passwordUppercase")
    .regex(/[0-9]/, "passwordNumber"),
});

export const RegisterPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const user = useAuthStore((state) => state.user);

  const signUp = useAuthStore((state) => state.signUp);

  // 2. Инициализируем хук формы и связываем его с Zod схемой
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      password: "",
    },
  });

  const phoneValue = watch("phone");

  // 3. Функция отправки (вызовется только если валидация пройдена)

  const onSubmit = async (data: {
    email: string;
    password: string;
    phone: string;
    name: string;
  }) => {
    try {
      const res = await signUp(
        data.email,
        data.password,
        data.phone,
        data.name,
      );
      console.log("Данные созданного пользователя:", res.user);

      navigate("/");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Неизвестная ошибка";
      console.error("Ошибка при регистрации:", message);
    }
  };

  return (
    <div className="register">
      <form className="reg-form" onSubmit={handleSubmit(onSubmit)} style={{}}>
        <h2>{t("signUp")}</h2>
        <Link className="link" to="/login">
          <div className="caret-right-div">
            {t("toSignIn")}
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

        <div className="row-div">
          <div className="input-title">{t("password")}</div>
          <div className="input-div">
            <span></span>
            <input
              {...register("password")}
              type="password"
              placeholder={t("passwordPlaceholder")}
              autoComplete="new-password"
            />
          </div>
          {errors.password && <p>{t(errors.password.message ?? "")}</p>}
        </div>

        <div className="row-div">
          <div className="input-title">{t("yourName")}</div>
          <div className="input-div">
            <span></span>
            <input {...register("name")} placeholder={t("namePlaceholder")} />
          </div>
          {errors.name && <p>{t(errors.name.message ?? "")}</p>}
        </div>

        <div className="row-div">
          <div className="input-title">{t("yourPhone")}</div>
          <div className="input-div">
            <span className="telephone-style-span"></span>
            <PhoneInput
              defaultCountry="UA"
              value={phoneValue}
              onChange={(val) =>
                setValue("phone", val || "", { shouldValidate: true })
              }
              placeholder={t("phonePlaceholder")}
            />
          </div>
          {errors.phone && <p>{t(errors.phone.message ?? "")}</p>}
        </div>

        <button type="submit" className="submit-button" disabled={isSubmitting}>
          {t("signUp")}
        </button>
      </form>
    </div>
  );
};
export default RegisterPage;
