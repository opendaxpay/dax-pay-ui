/**
 * 主数据下拉选项(展示层)
 *
 * label 保留「名称 (编号)」完整拼接形态供本地搜索命中, name/no/tag 用于下拉项与选中态的
 * 「左名称 + 右编号(可选灰签)」双列展示; 拿不到结构化字段时展示层回退到 label。
 */
export interface EntitySelectOption {
  /** 选项文案(本地搜索匹配用, 通常为「名称 (编号)」) */
  label: string;
  /** 左列名称(缺省回退 label) */
  name?: string;
  /** 右列编号(等宽灰字) */
  no?: string;
  /** 名称与编号之间的灰签(如「默认应用」) */
  tag?: string;
  /** 选项值 */
  value: string;
}
