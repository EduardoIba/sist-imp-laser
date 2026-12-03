import React from 'react';
import ReceivingLayout from '../layout/ReceivingLayout.jsx';
import { useReceiving } from '../workspace/ReceivingProvider.jsx';
import DashboardScreen from './dashboard/index.jsx';
import NewReceivingScreen from './new/index.jsx';
import InspectionScreen from './inspection/index.jsx';
import HistoryScreen from './history/index.jsx';
import PendingScreen from './pending/index.jsx';
import ReportsScreen from './reports/index.jsx';
import CatalogScreen from './catalog/index.jsx';

const screens = Object.freeze({
  dashboard: DashboardScreen,
  new: NewReceivingScreen,
  inspection: InspectionScreen,
  history: HistoryScreen,
  pending: PendingScreen,
  reports: ReportsScreen,
  catalog: CatalogScreen,
});

export default function ReceivingScreen() {
  const { screen } = useReceiving();
  const Page = screens[screen];
  return Page ? (
    <ReceivingLayout>
      <Page />
    </ReceivingLayout>
  ) : null;
}
