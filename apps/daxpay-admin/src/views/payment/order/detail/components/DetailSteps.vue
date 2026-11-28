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
   * 已发生节点为绿底对勾 + 时间, 未发生为浅灰底 + 深一档描边的空心圆 + 事实说明(pendingText),
   * 不适用(na)为虚线圆 + 弱化展示, 失败节点为红底叉号(第二行只保留发生时间, 原因看详情页签)。
   * 轨道按推进状态着色: 已完成段为绿(任一端完成即视为推进到位, 不适用节点不阻断),
   * 进入失败/终止节点保持中性, 失败之后的线段为虚线(流程中断)。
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
   * 连接线样式: 完成段着色(任一端已完成即视为推进到位), 进入失败/终止节点保持中性,
   * 失败节点之后的线段用虚线表达流程中断(静态字面量, 保证 Tailwind 可扫描生成)
   */
  function linkClass(index: number): string {
    const current = props.steps[index];
    const next = props.steps[index + 1];
    // 失败之后的所有线段: 后续仍无完成节点则一律虚线(中断链), 避免失败后先虚线又接实线的割裂;
    // 若失败之后又有节点完成(结果由其他来源补齐), 视为流程已恢复, 退回中性实线
    const lastErrorIndex = props.steps.findLastIndex((step) => step.error);
    const recoveredAfterError =
      lastErrorIndex !== -1 && props.steps.slice(lastErrorIndex + 1, index + 1).some((step) => step.done);
    const interrupted = lastErrorIndex !== -1 && index >= lastErrorIndex && !recoveredAfterError;
    if (interrupted) {
      return next?.done
        ? 'h-[1.5px] bg-gray-200 dark:bg-gray-600'
        : 'border-t-[1.5px] border-dashed border-gray-400 dark:border-gray-500';
    }
    // 进入失败节点: 失败不属于正常推进, 该段保持中性灰
    if (next?.error) {
      return 'h-[1.5px] bg-gray-200 dark:bg-gray-600';
    }
    // 终止节点(关闭/超时)前后不做完成着色, 避免「已终止仍显示为推进中」
    if (current?.closed || next?.closed) {
      return 'h-[1.5px] bg-gray-200 dark:bg-gray-600';
    }
    // 任一端已完成即视为推进到位(不适用节点不阻断, 如无回调的同步确认)
    if (current?.done || next?.done) {
      return 'h-[1.5px] bg-green-500';
    }
    return 'h-[1.5px] bg-gray-200 dark:bg-gray-600';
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
    // 不适用: 虚线空心, 与「待发生」的实心浅灰底区分
    if (step.na) {
      return 'border-[1.5px] border-dashed border-gray-400 bg-card text-gray-400 dark:border-gray-500';
    }
    // 待发生: 实线深一档 + 浅灰填充, 避免白底空心圆在白卡上"消失"
    return 'border-[1.5px] border-gray-400 bg-gray-50 text-gray-400 dark:border-gray-500 dark:bg-gray-800/40';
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
          class="absolute top-[9px] left-3 -right-3"
          :class="linkClass(index)"
        ></span>
        <div class="relative flex items-center">
          <span
            class="relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs"
            :class="nodeClass(step)"
          >
            <IconifyIcon v-if="step.error" icon="ant-design:close-outlined" />
            <IconifyIcon v-else-if="step.closed" icon="ant-design:minus-outlined" />
            <IconifyIcon v-else-if="step.na" icon="ant-design:minus-outlined" />
            <IconifyIcon v-else-if="step.done" icon="ant-design:check-outlined" />
          </span>
          <!-- 节点名加盖卡片底色: 轨道线从圆点连到下一圆点, 不压穿文字 -->
          <span class="relative z-10 ml-2 min-w-0 truncate bg-card pr-2 text-xs" :class="nameClass(step)">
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
          <template v-for="(note, noteIndex) in step.notes" :key="note.text">
            <span v-if="noteIndex > 0 || step.time || step.pendingText" class="shrink-0 text-muted-foreground/50">
              ·
            </span>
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
