import "./CustomDropdown.css";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useCategoryStore } from "../../store/useCategoryStore";

export const CustomDropdown = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);
  const navigate = useNavigate();
  const { t } = useTranslation();
  const changeCategory = useCategoryStore((state) => state.changeCategory);

  const [selectedCategory, setSelectedCategory] = useState<string>("");

  const handleCategoryClick = (cat: string) => {
    localStorage.setItem("currentPage", String(1));

    changeCategory(cat);
    setSelectedCategory(cat);
    navigate("/products");
    setIsOpen(false);
  };

  useEffect(() => {
    fetch(
      `${
        import.meta.env.VITE_API_URL || "http://localhost:5000"
      }/get_categories`,
    )
      .then((response) => {
        if (!response.ok) throw new Error(t("networkError"));
        return response.json();
      })
      .then((res) => {
        setCategories(res);
      })
      .catch((error) => console.error("Ошибка загрузки категорий:", error));
  }, [t]);
  return (
    <div
      className="drop-down-container"
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      <button className="category-button">{t("categories")}</button>

      {isOpen && (
        <ul>
          <li onClick={() => handleCategoryClick("allProducts")}>
            {t("allProducts")}
          </li>
          {categories.map((cat) => (
            <li key={cat} onClick={() => handleCategoryClick(cat)}>
              {cat}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
export default CustomDropdown;
