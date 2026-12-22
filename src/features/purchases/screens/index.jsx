import { SCREEN } from '@/features/navigation/screens.js';
import DashboardScreen from './dashboard/index.jsx';
import NewRequestScreen from './new-request/index.jsx';
import RequestsScreen from './requests/index.jsx';
import QuotesScreen from './quotes/index.jsx';
import ReportsScreen from './reports/index.jsx';
import SettingsScreen from './settings/index.jsx';
import React from 'react';
import {
  BuyerPendingScreen,
  BuyerInboxScreen,
  BuyerLotsScreen,
  BuyerSuppliersScreen,
} from './operations.jsx';

const purchaseScreens = Object.freeze({
  [SCREEN.BUYER_DASHBOARD]: DashboardScreen,
  [SCREEN.BUYER_NEW_REQUEST]: NewRequestScreen,
  [SCREEN.BUYER_REQUESTS]: RequestsScreen,
  [SCREEN.BUYER_INBOX]: BuyerInboxScreen,
  [SCREEN.BUYER_PENDING]: BuyerPendingScreen,
  [SCREEN.BUYER_LOTS]: BuyerLotsScreen,
  [SCREEN.BUYER_SUPPLIERS]: BuyerSuppliersScreen,
  [SCREEN.BUYER_QUOTES]: QuotesScreen,
  [SCREEN.BUYER_REPORTS]: ReportsScreen,
  [SCREEN.BUYER_SETTINGS]: SettingsScreen,
});

export function PurchaseScreen({ screen }) {
  const Page = purchaseScreens[screen];
  return Page ? <Page /> : null;
}
