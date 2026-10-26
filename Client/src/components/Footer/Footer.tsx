import "./Footer.css";
import {
  Telegram,
  Whatsapp,
  Facebook,
  Instagram,
  Youtube,
} from "react-bootstrap-icons";
import { useTranslation } from "react-i18next";
const Footer = () => {
  const { t } = useTranslation();
  const BootsTrapIconSize = 30;
  return (
    <div className="footer">
      <div className="footer-item">example@gmail.com</div>
      <div className="footer-item phone">
        <div>{t("techSupport")} +380 96 771 96 77</div>
        <div>{t("office")} +380 97 222 58 42</div>
      </div>
      <div className="footer-item">
        <a href="https://www.youtube.com/" target="_blank" rel="noreferrer">
          <Youtube size={BootsTrapIconSize} />
        </a>
        <a href="https://www.instagram.com/" target="_blank" rel="noreferrer">
          <Instagram size={BootsTrapIconSize} />
        </a>
        <a href="https://www.facebook.com/" target="_blank" rel="noreferrer">
          <Facebook size={BootsTrapIconSize} />
        </a>
      </div>
      <div className="footer-item adress">
        <div>{t("workTime")}</div>
        <div>{t("address")}</div>
      </div>
    </div>
  );
};

export default Footer;
