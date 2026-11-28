export { default as DescGrid } from './DescGrid.vue';
export { default as DetailEmpty } from './DetailEmpty.vue';
export { default as DetailRailGroup } from './DetailRailGroup.vue';
export { default as DetailSection } from './DetailSection.vue';
export { default as DetailSteps } from './DetailSteps.vue';
export { default as DetailTimeline } from './DetailTimeline.vue';
export { default as PayDetailHeader } from './PayDetailHeader.vue';
export type {
  DescItem,
  DetailStep,
  DetailStepNote,
  HeaderAction,
  MetaItem,
  RailRow,
  StatusTag,
  TimelineEvent,
} from './types';
export { formatTime, hasVisibleItem, isBlankValue } from './utils';
