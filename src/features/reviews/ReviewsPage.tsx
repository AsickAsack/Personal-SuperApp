import { useEffect } from "react";
import { ViewBar } from "@/app/ViewBar";
import { FoodPage } from "./food/FoodPage";
import { openSection, rememberSection, SECTIONS, useSection, type SectionId } from "./sections";
import { WorksPage } from "./works/WorksPage";

/** 맛집, 게임, 영화·드라마, 책의 리뷰. 종류마다 목록과 입력 칸이 다르고 별점과 사진은 같은 방식이다. */
export function ReviewsPage() {
  const { section } = useSection();
  useEffect(() => rememberSection(section), [section]);
  return (
    <>
      {section === "food" ? <FoodPage /> : <WorksPage key={section} kind={section} />}
      <ViewBar name="리뷰" views={SECTIONS} view={section} onSelect={(id) => openSection(id as SectionId)} />
    </>
  );
}
