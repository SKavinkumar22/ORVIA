import {useEffect,useRef,useState,type FormEvent} from 'react'
import {useSearchParams} from 'react-router'
import {ApiError,protectedRequest} from '@/lib/auth'
import {useReservationData} from './reservations/reservation-data'
import {PassengerHeader} from './passenger/premium-catalog'
import './billing.css'

type Line={name:string;price:string;quantity:number}
type Due={amount:string;dueAt:string;sequence:number;paid:boolean}
type Item={kind:'order'|'trip';id:string;reference:string;title:string;lines:Line[];total:string;balance:string;paidMinor?:string;refundedMinor?:string;transferredCreditMinor?:string;deadline:string;state:string;next:number;locked:boolean;choices:Due[][]}
type Entry={id:string;reservationId:string|null;orderId:string|null;createdAt:string;amount:string;total:string;balance:string;outcome:string;sequence:number;parts:number;snapshot:{title:string;reference:string;passenger:string;lines:Line[];method:string}}
type RefundEntry={id:string;paymentAttemptId:string;reservationId:string|null;orderId:string|null;amountMinor:string;currency:string;reason:string;createdAt:string;paymentAttempt:{snapshot:{title:string;reference:string};createdAt:string}}
const url='/api/billing'
const usd=(value:string|bigint)=>{const n=BigInt(value);return 'USD '+(n/100n).toLocaleString('en-US')+'.'+String(n%100n).padStart(2,'0')}
const date=(s:string)=>new Date(s).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'medium',timeZone:'UTC'})+' UTC'
const paid=(e:Entry)=>e.outcome==='SUCCEEDED'
const amountPaid=(x:{total:string;balance:string;paidMinor?:string})=>BigInt(x.paidMinor??(BigInt(x.total)-BigInt(x.balance)))
const progress=(p:bigint,t:bigint)=>t>0n?Number(p*10000n/t):0
const itemStatus=(a:Item)=>a.state==='OPEN'?(amountPaid(a)>0n?'Partially paid':'Payment pending'):a.state==='PAID'||a.state==='PAYMENT_CONFIRMED'?'Paid':a.state.charAt(0)+a.state.slice(1).toLowerCase().replaceAll('_',' ')
function Status({state,label}:{state:string;label:string}){return <span className="bill-status" data-state={state}>{label}</span>}
function PaymentProgress({paid,total}:{paid:bigint;total:bigint}){const value=progress(paid,total);return <div className="bill-progress"><div className="bill-line"><span>Payment progress</span><span>{(value/100).toFixed(1)}%</span></div><progress aria-label="Payment progress" value={value} max={10000}/></div>}
function ResourceCard({a,open}:{a:Item;open:(id:string)=>void}){
const next=a.locked?a.choices[0]?.[a.next-1]:null
return <article className="bill-panel bill-resource"><div className="bill-line"><span className="bill-kicker">{a.kind==='trip'?'Journey':'Space commerce'}</span><Status state={a.state} label={itemStatus(a)}/></div>
<h3>{a.title}</h3><small className="bill-reference">{a.reference}</small>
{a.state==='OPEN'?<><span>Outstanding balance</span><strong>{usd(a.balance)}</strong><PaymentProgress paid={amountPaid(a)} total={BigInt(a.total)}/><p>{usd(amountPaid(a))} net paid of {usd(a.total)}</p><p>{next?'Next '+usd(next.amount)+' due ':a.kind==='order'?'Stock hold ends ':'Pay by '}{date(next?.dueAt??a.deadline)}</p></>:<><strong>{usd(a.total)}</strong><p>{usd(amountPaid(a))} net paid</p>{BigInt(a.refundedMinor??0)>0n&&<p>{usd(a.refundedMinor!)} simulated refunds</p>}</>}
<button className={a.state==='OPEN'?'dx-primary':'dx-chip'} onClick={()=>open(a.id)}>{a.state==='OPEN'?'Review payment':'View details'}</button></article>}

function Lines({lines}:{lines:Line[]}){return <ul>{lines.map((l,i)=><li key={i}>{l.quantity} × {l.name} · {usd(BigInt(l.price)*BigInt(l.quantity))}</li>)}</ul>}
function Document({entry:e,close}:{entry:Entry;close:()=>void}){
const dialog=useRef<HTMLDialogElement>(null)
useEffect(()=>{dialog.current?.showModal()},[])
return <dialog ref={dialog} aria-labelledby="bill-doc" onClose={close}>
<div className="bill-panel bill-document">
<button type="button" className="dx-chip" onClick={()=>dialog.current?.close()}>Close document</button>
<strong>ORVIA · SANDBOX</strong><h2 id="bill-doc">Invoice and receipt</h2>
<p>Simulation only. No money collected. Not a tax invoice.</p>
<p className="bill-reference">Invoice INV-{e.id}<br/>Receipt REC-{e.id}<br/>{date(e.createdAt)}</p>
<h3>{e.snapshot.title}</h3><p>{e.snapshot.passenger} · {e.snapshot.reference}</p>
<Lines lines={e.snapshot.lines}/>
<p>Total {usd(e.total)}<br/>Payment {e.sequence} of {e.parts} · {usd(e.amount)}<br/>Paid to date {usd(amountPaid(e))}<br/>Remaining at issue {usd(e.balance)}</p>
<p>Sandbox wallet · Transaction {e.id}</p>
<button className="dx-primary" onClick={()=>window.print()}>Print or save PDF</button>
</div></dialog>}
export function Billing(){
const [params,go]=useSearchParams(),id=params.get('pay')
const {data,error,retry}=useReservationData<{items:Item[];history:Entry[];refunds:RefundEntry[];now:string}>(url)
const [parts,choose]=useState(1),[method,setMethod]=useState('wallet'),[busy,setBusy]=useState(false)
const [refundMinor,setRefundMinor]=useState(''),[refundBusy,setRefundBusy]=useState(false)
const [feedback,setFeedback]=useState(''),[doc,show]=useState<Entry>(),[query,search]=useState(''),[status,filter]=useState('All'),[limit,more]=useState(8)
const key=useRef({signature:'',requestId:''}),refundKey=useRef({signature:'',requestId:''}),heading=useRef<HTMLElement>(null)
useEffect(()=>{heading.current?.querySelector('h1')?.focus();window.scrollTo(0,0)},[id])
const items=data?.items??[],history=data?.history??[],refundHistory=data?.refunds??[],x=items.find(a=>a.id===id)
const schedule=x?.choices.find(a=>a.length===parts)??x?.choices[0]??[],due=x&&schedule[x.next-1]
const transactions=history.filter(e=>(!id||(e.orderId??e.reservationId)===id)&&(status==='All'||status===e.outcome)&&[e.id,e.snapshot.title,e.snapshot.reference].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
const active=items.filter(a=>a.state==='OPEN')
const archived=items.filter(a=>a.state!=='OPEN')
const outstanding=active.reduce((s,a)=>s+BigInt(a.balance),0n)
const received=items.reduce((sum,item)=>sum+BigInt(item.paidMinor??0),0n)
const refunded=refundHistory.reduce((sum,item)=>sum+BigInt(item.amountMinor),0n)
function open(target?:string){go(target?{panel:'billing',pay:target}:{panel:'billing'});choose(1);setMethod('wallet');setFeedback('');search('');filter('All')}
async function submit(){
if(!x||!due||busy)return
const body={kind:x.kind,id:x.id,amount:due.amount,sequence:due.sequence,parts:schedule.length,method,currency:'USD'}
const signature=JSON.stringify(body)
if(key.current.signature!==signature)key.current={signature,requestId:crypto.randomUUID()}
setBusy(true)
try{
const e=await protectedRequest<Entry>(url,'POST',{...body,requestId:key.current.requestId})
key.current.signature=''
setFeedback(paid(e)?'Sandbox payment confirmed · '+usd(e.amount)+' · Receipt available below.':'Sandbox payment declined. Balance unchanged. Select the sandbox wallet to retry.')
setMethod('wallet')
}catch(e){setFeedback(e instanceof ApiError?e.message:'Connection interrupted. Check history before retrying.')}
finally{setBusy(false);retry();window.scrollTo(0,0)}
}
const successfulOrderPayments=x?.kind==='order'?history.filter(entry=>entry.orderId===x.id&&paid(entry)):[]
const refundableOrderBalance=successfulOrderPayments.reduce((sum,entry)=>sum+BigInt(entry.amount),0n)-
	refundHistory.filter(entry=>entry.orderId===x?.id).reduce((sum,entry)=>sum+BigInt(entry.amountMinor),0n)
async function submitRefund(event:FormEvent<HTMLFormElement>){
event.preventDefault()
if(!x||x.kind!=='order'||!successfulOrderPayments[0]||refundBusy)return
const amount=refundMinor.trim()
if(!/^[1-9][0-9]{0,18}$/.test(amount)||BigInt(amount)>refundableOrderBalance){setFeedback('Enter an amount within the remaining eligible simulated payment.');return}
const body={paymentAttemptId:successfulOrderPayments[0].id,amountMinor:amount,reason:'Passenger-requested simulated order refund'}
const signature=JSON.stringify(body)
if(refundKey.current.signature!==signature)refundKey.current={signature,requestId:crypto.randomUUID()}
setRefundBusy(true)
try{
await protectedRequest('/api/billing/refunds','POST',{...body,requestId:refundKey.current.requestId})
refundKey.current.signature='';setRefundMinor('');setFeedback('Simulated refund recorded. No real money was transferred.')
}catch(failure){setFeedback(failure instanceof ApiError?failure.message:'Refund status could not be confirmed. Refresh the history before retrying.')}
finally{setRefundBusy(false);retry()}
}
return <section className="bill" ref={heading}>
<PassengerHeader id="billing-title" title={id?'Payment details':'Billing'} description="Sandbox only · No real money or banking details. All amounts in USD."/>
{feedback&&<p className="bill-note" role="status">{feedback}</p>}
{error?<div role="alert">{error} <button className="dx-chip" onClick={retry}>Retry</button></div>:!data?<p role="status">Updating balances…</p>:<>
{id?<button className="dx-chip" disabled={busy} onClick={()=>open()}>All billing</button>:<>
<div className="bill-grid bill-metrics">{([{label:'Outstanding balance',value:outstanding,tone:'due',hint:'Open payment obligations'},{label:'Net paid',value:received,tone:'paid',hint:`After ${usd(refunded)} simulated refunds`},{label:'Net paid + outstanding',value:received+outstanding,tone:'total',hint:'Current retained payments and obligations'}]).map(m=><div className="bill-panel bill-metric" data-tone={m.tone} key={m.label}><span>{m.label}</span><strong>{usd(m.value)}</strong><small>{m.hint}</small></div>)}</div>
<div className="bill-panel bill-overall"><PaymentProgress paid={received} total={received+outstanding}/><p>{usd(received)} net paid of {usd(received+outstanding)}</p></div>
<div className="bill-section-heading"><h2>Active payments</h2><span>{active.length} open</span></div>
{!active.length?<p className="bill-empty">No outstanding payments at the moment.</p>:<div className="bill-grid bill-resources">{active.map(a=><ResourceCard key={a.id} a={a} open={open}/>)}</div>}
<div className="bill-section-heading"><h2>Past trips and orders</h2><span>{archived.length} records</span></div>
{!archived.length?<p className="bill-empty">No past payment records yet.</p>:<div className="bill-grid bill-resources">{archived.map(a=><ResourceCard key={a.id} a={a} open={open}/>)}</div>}</>}
{id&&!x&&<p role="alert">This item is unavailable.</p>}
{x&&<div className="bill-grid">
<article className="bill-panel bill-detail"><Status state={x.state} label={itemStatus(x)}/><h2>{x.title}</h2><small className="bill-reference">{x.reference}</small>
<strong>{x.state==='OPEN'?usd(x.balance)+' remaining':usd(x.total)}</strong>
<p>{usd(amountPaid(x))} net paid of {usd(x.total)}{BigInt(x.transferredCreditMinor??0)>0n?` · includes ${usd(x.transferredCreditMinor!)} transferred credit`:''}</p>
{BigInt(x.refundedMinor??0)>0n&&<p>{usd(x.refundedMinor!)} simulated refunds recorded.</p>}
<PaymentProgress paid={amountPaid(x)} total={BigInt(x.total)}/>
<Lines lines={x.lines}/>
{x.state==='OPEN'&&<p>{x.kind==='order'?'Stock hold ends ':'Payment deadline '}{date(x.deadline)}</p>}
{x.kind==='order'&&amountPaid(x)>0n&&<p>Unfulfilled paid orders may be cancelled for a simulated refund. Fulfilled orders are not eligible.</p>}
<button className="dx-chip" disabled={busy} onClick={()=>go(x.kind==='order'?{panel:'commerce',shop:'Order',order:x.id}:{panel:'journeys',ticket:x.reference})}>{x.kind==='order'?'View order':'View trip'}</button>
</article>
{x.state==='OPEN'&&due&&<article className="bill-panel bill-payment"><span className="bill-kicker">Amount due for this payment</span><h2>Pay {usd(due.amount)}</h2>
{!x.locked&&<fieldset className="bill-plans"><legend>Choose payment plan</legend>{x.choices.map(c=><label className="bill-plan" key={c.length}><input type="radio" name="billing-plan" disabled={busy} checked={schedule.length===c.length} onChange={()=>choose(c.length)}/><span><b>{c.length===1?'Full payment':c.length+' instalments'}</b><small>{usd(c[0].amount)} due now{c.length>1?' · final '+date(c[c.length-1].dueAt):''}</small></span></label>)}</fieldset>}
<label>Simulation method<select disabled={busy} value={method} onChange={e=>setMethod(e.target.value)}><option value="wallet">Sandbox wallet</option><option value="decline">Test a decline</option></select></label>
<button className="dx-primary" disabled={busy} onClick={()=>void submit()}>{busy?'Processing…':'Simulate payment · '+usd(due.amount)}</button>
<p>No fees or interest. {x.kind==='trip'&&!x.locked?'The first attempt saves this plan, even if declined.':''}</p></article>}
</div>}
{x?.kind==='order'&&refundableOrderBalance>0n&&['PAYMENT_CONFIRMED','PARTIALLY_REFUNDED'].includes(x.state)&&<form className="bill-panel bill-payment" onSubmit={event=>void submitRefund(event)}>
<span className="bill-kicker">Unfulfilled order refund</span><h2>Request a partial refund</h2>
<p>{usd(refundableOrderBalance)} remains eligible from successful simulated payments. A full refund cancels the order and restores eligible stock.</p>
<label htmlFor="refund-amount">Refund amount in USD minor units<input id="refund-amount" inputMode="numeric" pattern="[1-9][0-9]*" maxLength={19} value={refundMinor} onChange={event=>setRefundMinor(event.target.value)} disabled={refundBusy}/></label>
<button className="dx-primary" type="submit" disabled={refundBusy||!refundMinor}>{refundBusy?'Recording…':'Record simulated refund'}</button>
</form>}
{x?.kind==='trip'&&schedule.length>0&&<><h2>Payment schedule</h2><div className="bill-grid">{schedule.map(d=><article className="bill-panel" key={d.sequence}><h3>{d.sequence} of {schedule.length} · {d.paid?'Paid':x.state!=='OPEN'?x.state:d.sequence===x.next&&transactions[0]?.outcome==='DECLINED'?'Declined':!x.locked&&d.sequence===1?'Due now':Date.parse(d.dueAt)<Date.parse(data.now)?'Overdue':Date.parse(d.dueAt)===Date.parse(data.now)?'Due now':'Upcoming'}</h3><strong>{usd(d.amount)}</strong><p>{date(d.dueAt)}</p><p>Paid {usd(d.paid?d.amount:0n)} · Outstanding {usd(d.paid?0n:d.amount)}</p></article>)}</div></>}
<div className="bill-section-heading"><h2>Transaction history</h2><span>{transactions.length} records</span></div>
<div className="bill-grid bill-filters"><label>Search transactions<input type="search" placeholder="Reference or trip name" value={query} onChange={e=>search(e.target.value)}/></label>
<label>Payment status<select value={status} onChange={e=>filter(e.target.value)}><option>All</option><option value="SUCCEEDED">Succeeded</option><option value="DECLINED">Declined</option></select></label></div>
{!transactions.length&&<p>No matching transactions.</p>}
{transactions.slice(0,limit).map(e=><article className="bill-panel bill-transaction" key={e.id}><div className="bill-line"><h3>{e.snapshot.title}</h3><Status state={e.outcome} label={paid(e)?'Succeeded':'Declined'}/></div><strong>{usd(e.amount)}</strong><p>{paid(e)?'Sandbox wallet':'Decline simulation'} · {date(e.createdAt)}</p><small>{e.snapshot.reference} · Transaction {e.id}</small>
{paid(e)&&<button className="dx-chip" onClick={()=>show(e)}>Invoice and receipt</button>}</article>)}
{transactions.length>limit&&<button className="dx-chip" onClick={()=>more(limit+8)}>Show more</button>}
<div className="bill-section-heading"><h2>Refund history</h2><span>{refundHistory.length} records</span></div>
{!refundHistory.length?<p>No simulated refunds have been recorded.</p>:refundHistory.filter(refund=>!id||(refund.orderId??refund.reservationId)===id).map(refund=><article className="bill-panel bill-transaction" key={refund.id}>
<div className="bill-line"><h3>{refund.paymentAttempt.snapshot.title}</h3><Status state="SUCCEEDED" label="Refund recorded"/></div>
<strong>{usd(refund.amountMinor)}</strong><p>{refund.reason} · {date(refund.createdAt)}</p>
<small>{refund.paymentAttempt.snapshot.reference} · Original payment {refund.paymentAttemptId}</small>
</article>)}
</>}
{doc&&<Document entry={doc} close={()=>show(undefined)}/>}
</section>}
