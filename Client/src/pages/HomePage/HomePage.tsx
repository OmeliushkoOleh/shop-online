import "./HomePage.css";
import ProductCard from "../../components/ProductCard";
import { useEffect, useState } from "react";
import type { IProduct } from "../../types";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

const HomePage = () => {
  const { t } = useTranslation();
  const [initialProducts, setInitialProducts] = useState<IProduct[]>([]);
  useEffect(() => {
    fetch(
      `${
        import.meta.env.VITE_API_URL || "http://localhost:5000"
      }/get_initial_products`,
    )
      .then((response) => {
        return response.json();
      })
      .then((response) => {
        setInitialProducts(response);
      });
  }, []);

  return (
    <div className="HomePage">
      <div>
        <h1>{t("aboutUs")}</h1>
        {t("aboutUsText")}
      </div>
      <div>
        <h1>{t("shopInfo")}</h1>
        {t("shopInfoText")}
      </div>
      <div>
        <h1>{t("otherInfo")}</h1>
        {t("otherInfoText")}
      </div>
      <Link className="link home-products-cta" to="/products">
        <div className="to-product-page">{t("goToProducts")}</div>
      </Link>
      <div className="recomended-products">
        {initialProducts.length > 0 ? <h2>{t("discountProducts")}</h2> : ""}
        <div className="initial-products-container">
          {initialProducts.length > 0 ? (
            initialProducts.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))
          ) : (
            <div>
              <h1>{t("loading")}</h1>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default HomePage;
