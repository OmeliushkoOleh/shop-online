import { useTranslation } from "react-i18next";

const OrdersPage = () => {
  const { t } = useTranslation();
  return <div>{t("emptyOrdersPage")}</div>;
};

export default OrdersPage;
