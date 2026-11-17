<script lang="ts" setup>
  import type { VxeTableInstance, VxeToolbarInstance } from 'vxe-table';

  import type { NotifyMessageRecord } from '#/api/system/notify/message.api';

  import { computed, onMounted, reactive, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { NotifyMessageApi } from '#/api/system/notify/message.api';
  import { BQuery, type QueryField } from '#/components/query';
  import { PermCodes } from '#/constants/perm-codes';
  import { usePermission } from '#/hooks/usePermission';

  import SentMessageSendDrawer from './SentMessageSendDrawer.vue';

  const router = useRouter();
  const { hasPermission } = usePermission();

  const loading = ref(false);

  const xTable = ref<VxeTableInstance>();
  const xToolbar = ref<VxeToolbarInstance>();

  // 查询条件
  const queryForm = ref<Record<string, any>>({});

  // 查询字段配置(标题关键字 + 发送人用户ID)
  const queryFields = computed<QueryField[]>(() => [
    {
      type: 'string',
      field: 'keyword',
      name: $t('system.notify.titleField'),
      placeholder: $t('system.notify.message.inputKeyword'),
    },
    {
      type: 'string',
      field: 'senderId',
      name: $t('system.notify.message.senderId'),
      placeholder: $t('system.notify.message.inputSenderId'),
    },
  ]);

  // 分页配置
  const pageConfig = ref({
    currentPage: 1,
    pageSize: 10,
    total: 0,
  });

  // 表格数据
  const tableData = ref<NotifyMessageRecord[]>([]);

  // 详情抽屉状态
  const detailModal = reactive({
    visible: false,
    record: {} as NotifyMessageRecord,
  });

  // 发送抽屉开关
  const sendDrawerVisible = ref(false);

  onMounted(() => {
    xTable.value?.connectToolbar(xToolbar.value as VxeToolbarInstance);
    queryPage();
  });

  /**
   * 查询分页数据
   */
  function queryPage() {
    loading.value = true;
    // 过滤空值, 避免空串传给后端
    const params: Record<string, any> = {};
    Object.entries(queryForm.value).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params[key] = value;
      }
    });
    NotifyMessageApi.page({
      current: pageConfig.value.currentPage,
      size: pageConfig.value.pageSize,
      ...params,
    })
      .then(({ data }) => {
        tableData.value = data?.records || [];
        pageConfig.value.total = Number(data?.total) || 0;
      })
      .finally(() => {
        loading.value = false;
      });
    return Promise.resolve();
  }

  /**
   * 重置查询
   */
  function resetQuery() {
    queryForm.value = {};
    pageConfig.value.currentPage = 1;
    queryPage();
  }

  /**
   * 查看详情
   */
  function handleView(row: NotifyMessageRecord) {
    detailModal.record = row;
    detailModal.visible = true;
  }

  /**
   * 跳转消息指向的站内路径
   */
  function handleLink(row: NotifyMessageRecord) {
    if (!row.link) {
      return;
    }
    router.push(row.link);
  }

  /**
   * 分页变化
   */
  function handlePageChange({ currentPage, pageSize }: any) {
    pageConfig.value.currentPage = currentPage;
    pageConfig.value.pageSize = pageSize;
    queryPage();
  }
</script>

<template>
  <div class="m-3 list-page-compact rounded-lg bg-background p-3">
    <!-- 查询区 -->
    <a-card>
      <BQuery :fields="queryFields" :query-params="queryForm" @query="queryPage" @reset="resetQuery" />
    </a-card>

    <div class="mt-4">
      <a-card>
        <vxe-toolbar ref="xToolbar" custom refresh :refresh-options="{ queryMethod: queryPage }">
          <template #buttons>
            <a-space>
              <!-- 发送消息(定向投递给商户管理员或指定用户) -->
              <a-button
                v-if="hasPermission(PermCodes.System.NotifyMessage.MANAGE)"
                type="primary"
                @click="sendDrawerVisible = true"
                >{{ $t('system.notify.message.send') }}</a-button
              >
            </a-space>
          </template>
        </vxe-toolbar>
        <!-- 数据表格: 按发送批次聚合的台账 -->
        <vxe-table ref="xTable" :row-config="{ keyField: 'bizNo' }" :data="tableData" :loading="loading">
          <!-- 序号 -->
          <vxe-column type="seq" :title="$t('common.seq')" width="60" align="center" />
          <!-- 标题 -->
          <vxe-column field="title" :title="$t('system.notify.titleField')" :min-width="220" show-overflow />
          <!-- 级别 -->
          <vxe-column field="level" :title="$t('system.notify.message.levelField')" :min-width="90" align="center">
            <template #default="{ row }">
              <a-tag v-if="row.level === 'important'" color="red">{{ $t('system.notify.severityImportant') }}</a-tag>
              <a-tag v-else>{{ $t('system.notify.severityNormal') }}</a-tag>
            </template>
          </vxe-column>
          <!-- 收件人数 -->
          <vxe-column
            field="recipientCount"
            :title="$t('system.notify.message.recipientCount')"
            :min-width="100"
            align="center"
          >
            <template #default="{ row }">{{ row.recipientCount ?? 0 }}</template>
          </vxe-column>
          <!-- 已读人数 -->
          <vxe-column field="readCount" :title="$t('system.notify.message.readCount')" :min-width="130" align="center">
            <template #default="{ row }">
              {{ $t('system.notify.message.readRatio', { read: row.readCount ?? 0, total: row.recipientCount ?? 0 }) }}
            </template>
          </vxe-column>
          <!-- 跳转路径 -->
          <vxe-column field="link" :title="$t('system.notify.message.linkField')" :min-width="160" show-overflow>
            <template #default="{ row }">
              <a-button v-if="row.link" type="link" size="small" @click="handleLink(row)">
                {{ row.link }}
              </a-button>
              <span v-else>-</span>
            </template>
          </vxe-column>
          <!-- 发送时间 -->
          <vxe-column
            field="createTime"
            :title="$t('system.notify.message.sendTime')"
            :min-width="160"
            formatter="formatDateTime"
          />
          <!-- 操作 -->
          <vxe-column fixed="right" width="100" :show-overflow="false" :title="$t('common.operation')">
            <template #default="{ row }">
              <a-space :size="2">
                <template #separator>
                  <a-divider type="vertical" />
                </template>
                <!-- 查看 -->
                <a-button type="link" size="small" @click="handleView(row)">{{ $t('common.view') }}</a-button>
              </a-space>
            </template>
          </vxe-column>
        </vxe-table>
        <vxe-pager
          size="medium"
          :loading="loading"
          :current-page="pageConfig.currentPage"
          :page-size="pageConfig.pageSize"
          :total="Number(pageConfig.total)"
          @page-change="handlePageChange"
        />
      </a-card>
    </div>

    <!-- 详情抽屉 -->
    <a-drawer
      v-model:open="detailModal.visible"
      :title="$t('system.notify.message.detailTitle')"
      :default-size="560"
      resizable
      :destroy-on-hidden="true"
    >
      <!-- 根元素内部第一层: 描述列表与正文分区 -->
      <div class="mb-4">
        <a-descriptions :column="1" bordered size="small">
          <!-- 标题 -->
          <a-descriptions-item :label="$t('system.notify.titleField')">
            {{ detailModal.record.title || '-' }}
          </a-descriptions-item>
          <!-- 级别 -->
          <a-descriptions-item :label="$t('system.notify.message.levelField')">
            <a-tag v-if="detailModal.record.level === 'important'" color="red">{{
              $t('system.notify.severityImportant')
            }}</a-tag>
            <a-tag v-else>{{ $t('system.notify.severityNormal') }}</a-tag>
          </a-descriptions-item>
          <!-- 跳转路径 -->
          <a-descriptions-item :label="$t('system.notify.message.linkField')">
            {{ detailModal.record.link || '-' }}
          </a-descriptions-item>
          <!-- 收件人数 -->
          <a-descriptions-item :label="$t('system.notify.message.recipientCount')">
            {{ detailModal.record.recipientCount ?? 0 }}
          </a-descriptions-item>
          <!-- 已读人数 -->
          <a-descriptions-item :label="$t('system.notify.message.readCount')">
            {{ detailModal.record.readCount ?? 0 }}
          </a-descriptions-item>
          <!-- 发送时间 -->
          <a-descriptions-item :label="$t('system.notify.message.sendTime')">
            {{ formatDateTime(detailModal.record.createTime) || '-' }}
          </a-descriptions-item>
        </a-descriptions>
      </div>
      <!-- 正文: 保留换行展示 -->
      <div class="message-content">
        <div class="message-content__title">{{ $t('system.notify.content') }}</div>
        <div class="message-content__body">{{ detailModal.record.content || '-' }}</div>
      </div>
    </a-drawer>

    <!-- 发送抽屉 -->
    <SentMessageSendDrawer v-model:open="sendDrawerVisible" @success="queryPage" />
  </div>
</template>

<style scoped>
  .message-content__title {
    margin-bottom: 8px;
    font-size: 14px;
    font-weight: 500;
  }

  .message-content__body {
    padding: 12px;
    font-size: 13px;
    line-height: 1.7;
    word-break: break-all;
    white-space: pre-wrap;
    background: hsl(var(--muted) / 40%);
    border-radius: 8px;
  }
</style>
