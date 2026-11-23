<script lang="ts" setup>
  import type { NotifyNoticeBrief } from '#/api/system/notify/user.api';

  import { onMounted, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { useActionColumnWidth } from '@daxpay/ui-biz/hooks/useActionColumnWidth';

  import { NotifyUserApi } from '#/api/system/notify/user.api';
  import { NotifyDetailModal } from '#/components/notify';
  import { useMessage } from '#/hooks/useMessage';
  import { useNotifyStore } from '#/store/notify';

  const store = useNotifyStore();
  const { confirm, message } = useMessage();

  // 操作列宽度按界面语言补偿(日/韩/泰/越等操作文案更长, 固定宽度会裁掉按钮)
  const actionColumnWidth = useActionColumnWidth(100);

  const loading = ref(false);
  // 通知列表
  const list = ref<NotifyNoticeBrief[]>([]);
  // 标题筛选
  const title = ref('');
  // 仅未读
  const onlyUnread = ref(false);
  // 分类筛选(空=全部; notice=系统公告; 其余为个人消息业务事件码前缀)
  const category = ref('');
  // 分类选项(事件码前缀与后端 NotifyEventEnum 对齐)
  const categoryOptions = [
    { label: $t('system.notify.all'), value: '' },
    { label: $t('system.notify.categoryNotice'), value: 'notice' },
    { label: $t('system.notify.categoryMch'), value: 'mch' },
    { label: $t('system.notify.categoryTrade'), value: 'trade' },
  ];

  // 详情弹窗
  const detailOpen = ref(false);
  // 详情查看目标(类型 + id), 正文由组件内请求完整详情
  const viewTarget = ref<null | { id: string; type: string }>(null);
  // 列表已知标题, 详情返回前即时展示
  const detailTitle = ref('');

  /**
   * 类型文本
   */
  function typeText(v?: string) {
    return v === 'message' ? $t('system.notify.messageType') : $t('system.notify.noticeType');
  }

  /**
   * 是否重要通知(公告用 severity, 个人消息用 level)
   */
  function isImportant(row: NotifyNoticeBrief) {
    return row.level === 'important' || row.severity === 'important';
  }

  /**
   * 拉取通知列表
   */
  function fetchList() {
    loading.value = true;
    // 公告与个人消息同接口返回: 业务分类走 bizTypePrefix(后端仅作用于个人消息), 系统公告在前端按类型过滤
    const bizTypePrefix = ['', 'notice'].includes(category.value) ? undefined : category.value;
    NotifyUserApi.page({ bizTypePrefix, onlyUnread: onlyUnread.value })
      .then(({ data }) => {
        let records = data ?? [];
        if (category.value === 'notice') {
          records = records.filter((n) => n.type === 'notice');
        } else if (category.value) {
          // 前缀筛选只作用于个人消息, 公告需在前端剔除, 保证分类互斥
          records = records.filter((n) => n.type !== 'notice');
        }
        if (title.value) {
          const kw = title.value.trim();
          records = records.filter((n) => (n.title ?? '').includes(kw));
        }
        list.value = records;
        loading.value = false;
      })
      .catch(() => {
        list.value = [];
        loading.value = false;
      });
  }

  /**
   * 重置筛选
   */
  function resetFilter() {
    category.value = '';
    title.value = '';
    onlyUnread.value = false;
    fetchList();
  }

  /**
   * 标记单条已读
   */
  async function handleRead(row: NotifyNoticeBrief) {
    if (!row.type || !row.id) return;
    await NotifyUserApi.read(row.type, row.id);
    row.isRead = true;
    store.refresh().catch(() => {});
  }

  /**
   * 查看正文(打开详情弹窗, 未读则自动标记已读)
   */
  function handleView(row: NotifyNoticeBrief) {
    if (!row.type || !row.id) return;
    viewTarget.value = { id: row.id, type: row.type };
    detailTitle.value = row.title ?? '';
    detailOpen.value = true;
    // 以列表行阅读状态判定, 未读则标记(标记用原 row 的 type/id)
    if (!row.isRead) {
      handleRead(row);
    }
  }

  /**
   * 全部已读
   */
  function handleReadAll() {
    confirm({
      title: $t('system.notify.readAll'),
      content: $t('system.notify.confirmReadAll'),
      onOk: () => {
        NotifyUserApi.readAll().then(() => {
          message.success($t('common.saveSuccess'));
          fetchList();
          store.refresh().catch(() => {});
        });
      },
    });
  }

  onMounted(() => {
    fetchList();
  });
</script>

<template>
  <div class="m-3 list-page-compact rounded-lg bg-background p-3">
    <!-- 筛选 -->
    <a-card>
      <!-- 分类筛选(系统公告 + 个人消息业务域) -->
      <div class="mb-3">
        <a-radio-group v-model:value="category" button-style="solid" @change="fetchList">
          <a-radio-button v-for="opt in categoryOptions" :key="opt.value" :value="opt.value">{{
            opt.label
          }}</a-radio-button>
        </a-radio-group>
      </div>
      <a-form layout="inline">
        <a-form-item :label="$t('system.notify.titleField')">
          <a-input
            v-model:value="title"
            allow-clear
            :placeholder="$t('system.notify.inputTitle')"
            @press-enter="fetchList"
          />
        </a-form-item>
        <a-form-item :label="$t('system.notify.readStatus')">
          <a-radio-group v-model:value="onlyUnread" @change="fetchList" button-style="solid">
            <a-radio-button :value="false">{{ $t('system.notify.all') }}</a-radio-button>
            <a-radio-button :value="true">{{ $t('system.notify.onlyUnread') }}</a-radio-button>
          </a-radio-group>
        </a-form-item>
        <a-form-item>
          <a-button type="primary" @click="fetchList">{{ $t('common.query') }}</a-button>
        </a-form-item>
        <a-form-item>
          <a-button @click="resetFilter">{{ $t('common.reset') }}</a-button>
        </a-form-item>
      </a-form>
    </a-card>

    <div class="mt-4">
      <a-card>
        <vxe-toolbar custom refresh :refresh-options="{ queryMethod: fetchList }">
          <template #buttons>
            <a-space>
              <a-button type="primary" :disabled="!list.some((n) => !n.isRead)" @click="handleReadAll">
                {{ $t('system.notify.readAll') }}
              </a-button>
            </a-space>
          </template>
        </vxe-toolbar>
        <!-- 通知列表 -->
        <vxe-table :row-config="{ keyField: 'id' }" :data="list" :loading="loading">
          <!-- 序号 -->
          <vxe-column type="seq" :title="$t('common.seq')" width="60" align="center" />
          <!-- 标题(点击查看正文, 重要红色 + 未读加粗 + 聚合计数) -->
          <vxe-column field="title" :title="$t('system.notify.titleField')" :min-width="220">
            <template #default="{ row }">
              <div class="flex min-w-0 items-center gap-1">
                <!-- 未读红点 -->
                <span v-if="!row.isRead" class="size-1.5 shrink-0 rounded-full bg-red-500"></span>
                <span
                  class="block min-w-0 cursor-pointer truncate hover:underline"
                  :class="[isImportant(row) ? 'text-red-500' : '', row.isRead ? 'font-normal' : 'font-semibold']"
                  @click="handleView(row)"
                >
                  {{ row.title }}
                </span>
                <span v-if="(row.bizCount ?? 0) > 1" class="shrink-0 text-xs text-muted-foreground"
                  >×{{ row.bizCount }}</span
                >
              </div>
            </template>
          </vxe-column>
          <!-- 类型 -->
          <vxe-column field="type" :title="$t('system.notify.typeField')" :width="100" align="center">
            <template #default="{ row }">
              <a-tag :color="row.type === 'message' ? 'blue' : 'green'">{{ typeText(row.type) }}</a-tag>
            </template>
          </vxe-column>
          <!-- 重要程度 -->
          <vxe-column field="severity" :title="$t('system.notify.severity')" :width="100" align="center">
            <template #default="{ row }">
              <a-tag v-if="isImportant(row)" color="red">{{ $t('system.notify.severityImportant') }}</a-tag>
              <span v-else-if="row.type === 'notice'">{{ $t('system.notify.severityNormal') }}</span>
              <span v-else>-</span>
            </template>
          </vxe-column>
          <!-- 置顶 -->
          <vxe-column field="isTop" :title="$t('system.notify.isTop')" :width="80" align="center">
            <template #default="{ row }">
              <a-tag v-if="row.isTop" color="gold">{{ $t('system.notify.isTop') }}</a-tag>
              <span v-else>-</span>
            </template>
          </vxe-column>
          <!-- 读状态 -->
          <vxe-column field="isRead" :title="$t('system.notify.readStatus')" :width="100" align="center">
            <template #default="{ row }">
              <a-tag v-if="row.isRead" color="default">{{ $t('system.notify.read') }}</a-tag>
              <a-tag v-else color="processing">{{ $t('system.notify.unread') }}</a-tag>
            </template>
          </vxe-column>
          <!-- 创建时间 -->
          <vxe-column
            field="createTime"
            :title="$t('system.notify.createTime')"
            :width="160"
            formatter="formatDateTime"
          />
          <!-- 操作 -->
          <vxe-column fixed="right" :width="actionColumnWidth" :show-overflow="false" :title="$t('common.operation')">
            <template #default="{ row }">
              <!-- 标为已读 -->
              <a-button v-if="!row.isRead" type="link" size="small" @click="handleRead(row)">{{
                $t('system.notify.markRead')
              }}</a-button>
              <span v-else>-</span>
            </template>
          </vxe-column>
        </vxe-table>
      </a-card>
    </div>

    <!-- 正文详情(共用组件: 元信息 + 完整正文) -->
    <NotifyDetailModal v-model:open="detailOpen" :target="viewTarget" :detail-title="detailTitle" />
  </div>
</template>
