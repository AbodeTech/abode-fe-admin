"use client"

import { Suspense } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { USER_TRANSACTION_PAGE_SIZE, useUserDetailTransactions } from "../../hooks/use-user-detail"
import { Pagination } from "@/components/shared/Pagination"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { CommissionTransactionsTable } from "./tables/CommissionTransactionsTable"
import { OtherTransactionsTable } from "./tables/OtherTransactionsTable"

type TransactionCategory = "commission" | "other"

function TransactionPage({ userId, category }: { userId: string; category: TransactionCategory }) {
  const searchParams = useSearchParams()
  const pageParam = `${category}Page`
  const requestedPage = Number(searchParams.get(pageParam))
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const { data, isPending, isError, isPlaceholderData } = useUserDetailTransactions(userId, category, page)

  if (isPending) return <Skeleton className="h-48 w-full" aria-label="Loading transactions" />
  if (isError) return <p role="alert" className="py-6 text-center">Couldn&apos;t load transactions.</p>

  const lastPage = Math.max(1, Math.ceil(data.total / USER_TRANSACTION_PAGE_SIZE))
  if (!isPlaceholderData && (page > lastPage || (searchParams.has(pageParam) && requestedPage !== page))) {
    const params = new URLSearchParams(searchParams)
    params.set(pageParam, String(Math.min(page, lastPage)))
    return (
      <div className="py-6 text-center">
        <p>This transaction page is unavailable.</p>
        <Link href={`?${params}`} replace scroll={false} className="underline">Go to an available page</Link>
      </div>
    )
  }

  const Table = category === "commission" ? CommissionTransactionsTable : OtherTransactionsTable

  return (
    <>
      {isPlaceholderData && <Skeleton className="h-48 w-full" aria-label="Loading transactions" />}
      <div hidden={isPlaceholderData}>
        <Table transactions={data.items} />
        <Pagination count={data.total} limit={USER_TRANSACTION_PAGE_SIZE} pageParam={pageParam} />
      </div>
    </>
  )
}

export function UserTransactions({ userId }: { userId: string }) {
  return (
    <div className="space-y-8 mt-16">
      <Tabs defaultValue="commission" className="w-full">
        <TabsList className="grid w-full grid-cols-2 !h-fit">
          <TabsTrigger value="commission" className="!py-3">Commission Transactions</TabsTrigger>
          <TabsTrigger value="other" className="!py-3">Other Transactions</TabsTrigger>
        </TabsList>
        <TabsContent value="commission">
          <Suspense fallback={<Skeleton className="h-48 w-full" />}>
            <TransactionPage userId={userId} category="commission" />
          </Suspense>
        </TabsContent>
        <TabsContent value="other">
          <Suspense fallback={<Skeleton className="h-48 w-full" />}>
            <TransactionPage userId={userId} category="other" />
          </Suspense>
        </TabsContent>
      </Tabs>
    </div>
  )
}
