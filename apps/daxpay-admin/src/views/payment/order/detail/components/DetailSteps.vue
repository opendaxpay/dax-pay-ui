<script lang="ts" setup>
  import type { DetailStep, DetailStepNote } from '../types';

  import { computed } from 'vue';

  import { formatDate, formatDateTime } from '@vben/utils';

  import { IconifyIcon } from '@vben-core/icons';

  defineOptions({ name: 'DetailSteps' });

  /**
   * 生命周期步骤条(订单/支付/回调确认/通知多源聚合)
   *
   * 节点可点击(带 tab 时), 点击后由父页切对应 Tab;
   * 已发生节点为绿底对勾 + 时间, 未发生为灰色空心圆 + 事实说明(pendingText),
   * 不适用(na)为虚线圆 + 弱化展示, 失败节点为红底叉号。
   * 支付成功节点的副行可带退款状态等补充项(notes), 语义色文字可点击下钻(不用 tag, 避免破坏水平基线)。
   */
  const props = defineProps<{
    /** 步骤列表 */
    steps: DetailStep[];
  }>();

  const emit = defineEmits<{
    /** 点击副行补充项 */
    selectNote: [note: DetailStepNote];
  }>();

  /** 基准日(首个有时间节点的日期; 同日只显示时分秒, 跨日补月日) */
  const baseDate = computed(() => {
    const firstTime = props.steps.find((step) => !!step.time)?.time;
    return firstTime ? formatDate(firstTime, 'YYYY-MM-DD') : '';
  });

  /**
   * 节点是否未发生(既未完成也非失败/终止/不适用)
   */
  function isIdle(step: DetailStep): boolean {
    return !step.done && !step.error && !step.na && !step.closed;
  }

  /**
   * 连接线是否成功贯通(当前节点与下一节点都已完成且都不是失败节点)
   */
  function isLinked(index: number): boolean {
    const current = props.steps[index];
    const next = props.steps[index + 1];
    return !!current?.done && !current.error && !!next?.done && !next.error;
  }

  /**
   * 节点圆点样式(静态字面量, 保证 Tailwind 可扫描生成)
   */
  function nodeClass(step: DetailStep): string {
    if (step.error) {
      return 'bg-red-500 text-white';
    }
    if (step.done) {
      return 'bg-green-500 text-white';
    }
    if (step.closed) {
      return 'bg-gray-400 text-white';
    }
    if (step.na) {
      return 'border border-dashed border-gray-300 bg-white text-gray-400 dark:border-gray-600 dark:bg-transparent';
    }
    return 'border border-gray-300 bg-white dark:border-gray-600 dark:bg-transparent';
  }

  /**
   * 节点名称样式(未发生/不适用弱化; 静态字面量, 保证 Tailwind 可扫描生成)
   */
  function nameClass(step: DetailStep): string {
    if (step.na) {
      return 'text-muted-foreground/70';
    }
    return isIdle(step) ? 'font-normal text-muted-foreground' : 'font-medium text-foreground';
  }

  /**
   * 紧凑时间文案(同日 HH:mm:ss, 跨日 MM-DD HH:mm:ss; 完整日期放 title)
   */
  function timeText(value?: null | string): string {
    if (!value) {
      return '';
    }
    const day = formatDate(value, 'YYYY-MM-DD');
    return formatDate(value, day === baseDate.value ? 'HH:mm:ss' : 'MM-DD HH:mm:ss');
  }

  /**
   * 时间完整文案(悬浮提示)
   */
  function timeTitle(value?: null | string): string {
    return value ? formatDateTime(value) : '';
  }

  /**
   * 副行补充项颜色
   */
  function noteClass(note: DetailStepNote): string {
    switch (note.tone) {
      case 'danger': {
        return 'text-red-500';
      }
      case 'info': {
        return 'text-blue-500';
      }
      case 'warning': {
        return 'text-orange-500';
      }
      default: {
        return 'text-muted-foreground';
      }
    }
  }

  /**
   * 点击副行补充项(带 tab 时交回父页切 Tab)
   */
  function handleNoteSelect(note: DetailStepNote) {
    if (!note.tab) {
      return;
    }
    emit('selectNote', note);
  }
</script>

<template>
  <div class="w-full overflow-x-auto">
    <div class="flex w-full min-w-[560px] items-start">
      <div v-for="(step, index) in steps" :key="step.key" class="relative min-w-0 flex-1 px-0.5 pb-1">
        <!-- 轨道线: 从当前圆点中心连到下一圆点中心, 绝对定位不参与宽度分配 -->
        <span
          v-if="index < steps.length - 1"
          class="absolute top-[9px] left-3 -right-3 h-px"
          :class="isLinked(index) ? 'bg-green-400' : 'bg-gray-200 dark:bg-gray-600'"
        ></span>
        <div class="relative flex items-center">
          <span
            class="relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px]"
            :class="nodeClass(step)"
          >
            <IconifyIcon v-if="step.error" icon="ant-design:close-outlined" />
            <IconifyIcon v-else-if="step.closed" icon="ant-design:minus-outlined" />
            <IconifyIcon v-else-if="step.na" icon="ant-design:minus-outlined" />
            <IconifyIcon v-else-if="step.done" icon="ant-design:check-outlined" />
          </span>
          <span class="ml-2 min-w-0 truncate text-xs" :class="nameClass(step)">
            {{ step.name }}
          </span>
        </div>
        <div
          v-if="step.time || step.pendingText || step.notes?.length"
          class="mt-1.5 flex min-w-0 items-center gap-1 pl-7 text-xs"
        >
          <span v-if="step.time" class="truncate font-mono text-muted-foreground" :title="timeTitle(step.time)">
            {{ timeText(step.time) }}
          </span>
          <span
            v-else-if="step.pendingText"
            class="truncate text-muted-foreground"
            :class="step.na ? 'opacity-70' : ''"
          >
            {{ step.pendingText }}
          </span>
          <template v-for="note in step.notes" :key="note.text">
            <span class="shrink-0 text-muted-foreground/50">·</span>
            <!-- 副行补充项(如退款状态): 语义色文字, 点击下钻; 不用 tag, 避免破坏步骤条水平基线 -->
            <button
              class="shrink-0 border-0 bg-transparent p-0 text-xs whitespace-nowrap"
              :class="[noteClass(note), note.tab ? 'cursor-pointer hover:underline' : 'cursor-default']"
              type="button"
              @click.stop="handleNoteSelect(note)"
            >
              {{ note.text }}
            </button>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>
