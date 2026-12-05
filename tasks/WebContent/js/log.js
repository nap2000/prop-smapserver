/*
This file is part of SMAP.

SMAP is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

SMAP is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with SMAP.  If not, see <http://www.gnu.org/licenses/>.

*/

/*
 * Purpose: Manage the panels that display graphs, maps etc of results data
 */

"use strict";

import localise from "../../../smapServer/WebContent/js/app/localise";
import globals from "../../../smapServer/WebContent/js/app/globals.js";
import {
	addHourglass,
	checkLoggedIn,
	downloadFile,
	getLoggedInUser,
	localTime,
	removeHourglass,
	setupUserProfile
} from "../../../smapServer/WebContent/js/app/common";
import "../../../smapServer/WebContent/js/libs/bootstrap-datetimepicker-flatpickr-bridge.js";

const $ = window.$;
const moment = window.moment;

var gUserLocale = navigator.language;
if (typeof localStorage !== "undefined") {
	try {
		gUserLocale = localStorage.getItem("user_locale") || navigator.language;
	} catch (error) {
		gUserLocale = navigator.language;
	}
}

window.gUserLocale = gUserLocale;

localise.initLocale(gUserLocale).then(function () {
	window.moment = window.moment || moment;


	var table;
	var gSelectedRecord;
	
	$(document).ready(function() {

		window.moment = moment;		// Make moment global for use by common.js
        setCustomLogs();
		setTheme();
		setupUserProfile();
		localise.setlang();		// Localise HTML

		/*
  	     * Add date time picker to usage date
  		 */
		moment.locale();
		$('#logMonth').datetimepicker({
			useCurrent: false,
			format: "MM/YYYY",
			viewMode: "months",
			locale: gUserLocale || 'en'
		}).data("DateTimePicker").date(moment());

		$('#next_btn').click(function (){
			addMonth();
			checkLoggedIn(table.ajax.url(getLogUrl()).load);
		});

		$('#prev_btn').click(function (){
			subtractMonth();
			checkLoggedIn(table.ajax.url(getLogUrl()).load);
		});

		$('.table_filter').off().on('blur', function () {
			checkLoggedIn(table.ajax.url(getLogUrl()).load);
		});

		getLoggedInUser(userDone, false, true, undefined);

		/*
		 * Reports
		 */
		moment.locale();
		$('#usageDate').datetimepicker({
			useCurrent: false,
			locale: gUserLocale || 'en'
		}).data("DateTimePicker").date(moment());

		$('#m_hourly_sr').click(function(){
			window.bsModalShow('#hourly_sr_popup');
		});

		/*
		 * The audit of erased data
		 */
		$('#m_erased').click(function(e){
			e.preventDefault();
			window.bsModalShow('#erased_popup');
			showErasures();
		});
		$('#erased_back').click(function(){
			if(gErasedLevel === 'history') {
				showCases(gErasure);
			} else {
				showErasures();
			}
		});

		$('#hourly_sr_save').click(function() {
			var usageMsec = $('#usageDate').data("DateTimePicker").date(),
				d = new Date(usageMsec),
				month = d.getMonth() + 1,
				year = d.getFullYear(),
				day = d.getDate(),
				url;

			var tz = globals.gTimezone;
			url = "/surveyKPI/adminreport/logs/hourly/" + year + "/" + month + "/" + day + '?tz=' + tz;

			downloadFile(url);

		});
		
	});

	function userDone() {
		var url = getLogUrl();
		table = new DataTable('#log_table', {
			processing: true,
			scrollY: '70vh',
			//scrollX: true,
			scrollCollapse: true,
			fixedHeader: {
				header: true,
				footer: true
			},
			select: {
				selector: 'td:not(:first-child)'
			},
			deferRender: true,
			ajax: url,
			// sName and note are HTML encoded by the server, the other columns are set by the server
			columns: [
				{ "data": "id" },
				{ "data": "log_time" },
				{ "data": "sName", "width": "200px"  },
				{ "data": "userIdent" },
				{ "data": "event" },
				{ "data": "note" },
				{ "data": "server" }
			],
			order: [[ 0, "desc" ]],
			columnDefs: [{
				targets: [1],
				render: function (data, type, full, meta) {
					return localTime(data);
				}
			},
			{
				/*
				 * The person, and under it the application that acted for them.
				 *
				 * Two different facts: the user is who the entry is attributed to, the agent is what
				 * made it. Absent for anything somebody did themselves, which is most entries - and
				 * kept out of the filter and the search, which are about the person.
				 */
				targets: [3],
				render: function (data, type, full, meta) {
					if (type !== 'display') {
						return data;
					}
					var h = data ? $('<div>').text(data).html() : '';
					if (full.agent) {
						h += '<div class="text-muted small">' + localise.set["mcp_via"] + ' ' +
							$('<div>').text(full.agent).html() + '</div>';
					}
					return h;
				}
			}
			],
			initComplete: function () {
				this.api().columns().every( function () {
					var column = this;
					if (column.index() === 2 || column.index() === 3 || column.index() === 4 || column.index() === 6) {
						// Keep the footer's hidden label, the select is named after its column
						var select = $('<select style="width:100%;"><option value=""></option></select>')
							.attr('aria-label', (localise.set["c_filter"] || 'Filter') + ': ' + $(column.header()).text())
							.appendTo($(column.footer()))
							.on('change', function () {
								var val = $.fn.dataTable.util.escapeRegex(
									$(this).val()
								);

								column
									.search(val ? '^' + val + '$' : '', true, false)
									.draw();
							});

						column.data().unique().sort().each(function (d, j) {
							select.append('<option value="' + d + '">' + d + '</option>')
						});
					}
				} );

			}
		});

		$('#log_table').find('td').css('white-space','initial').css('word-wrap', 'break-word');

		$('#m_refresh').click(function(e) {	// Add refresh action
			checkLoggedIn(table.ajax.reload)
		});

		// Respond to selection of a row
		$(".row_selected").attr('aria-disabled', true).addClass("disabled");
		table.off('select').on('select', function (e, dt, type, indexes) {
			var records = table.rows('.selected').data();
			if(records.length > 0 && records[0].sId > 0) {
				$(".row_selected").attr('aria-disabled', false).removeClass("disabled");
				gSelectedRecord = records[0].sId;
			}
		});
		table.off('deselect').on('deselect', function (e, dt, type, indexes) {
			gSelectedRecord = undefined;
			$('#details_btn').addClass("disabled");
		});

		$('#details_btn').click(function(){
			showDetails();
		});

	}
	function showDetails() {

		addHourglass();
		$.ajax({
			url: "/surveyKPI/surveys/summary/id/" + gSelectedRecord,
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				$('#survey_project').val(data.projectName);
				window.bsModalShow('#surveyDetails');

				console.log(JSON.stringify(data));
			},
			error: function(xhr, textStatus, err) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;  // Not an error
				} else {
					alert(localise.set["c_error"] + ": " + err);
				}
			}
		});

	}

	/*
	 * Erased data: the erasures, the cases kept for one, the history kept for a case
	 * Everything is written as text, none of it is HTML.  Times are in the user's time zone, set by the server
	 */
	var gErasure;
	var gErasedLevel;

	function erasedGet(url, done) {
		addHourglass();
		$.ajax({
			url: url + (url.indexOf('?') >= 0 ? '&' : '?') + 'tz=' + encodeURIComponent(globals.gTimezone),
			dataType: 'json',
			cache: false,
			success: function(data) {
				removeHourglass();
				done(data || []);
			},
			error: function(xhr) {
				removeHourglass();
				if(xhr.readyState == 0 || xhr.status == 0) {
					return;
				}
				$('#erased_content').empty().append($('<div class="alert alert-danger">').text(localise.set["c_error"] + ': ' + xhr.status));
			}
		});
	}

	function erasedTable(headings, rows) {
		var $table = $('<table class="table table-sm table-striped">'),
			$tr = $('<tr>');
		headings.forEach(function(h) {
			$tr.append($('<th scope="col">').text(h));
		});
		$table.append($('<thead>').append($tr));
		var $body = $('<tbody>');
		rows.forEach(function(r) {
			$body.append(r);
		});
		$table.append($body);
		return $table;
	}

	function td(v) {
		return $('<td>').text(v === undefined || v === null ? '' : v);
	}

	function howName(how) {
		return localise.set["er_how_" + how] || how;
	}

	function showErasures() {
		gErasedLevel = 'erasures';
		$('#erased_back').addClass('d-none');
		$('#erased_where').text('');
		erasedGet('/surveyKPI/erased', function(list) {
			if(list.length === 0) {
				$('#erased_content').empty().append($('<p>').text(localise.set["er_none"]));
				return;
			}
			var rows = list.map(function(e) {
				var $tr = $('<tr>');
				$tr.append(td(e.erasedAt), td(e.surveyName), td(howName(e.how)), td(e.erasedBy),
					td((e.tables || []).join(', ')), td(e.records), td(e.cases), td(e.events));
				var $btn = $('<button type="button" class="btn btn-sm btn-outline-primary">').text(localise.set["er_cases"]);
				if(!e.cases) {
					$btn.prop('disabled', true);
				}
				$btn.on('click', function() {
					showCases(e);
				});
				$tr.append($('<td>').append($btn));
				return $tr;
			});
			$('#erased_content').empty().append(erasedTable([localise.set["er_when"], localise.set["c_survey"],
				localise.set["er_how"], localise.set["er_by"], localise.set["c_tables"], localise.set["c_records"],
				localise.set["er_cases"], localise.set["c_events"], ''], rows));
		});
	}

	function showCases(erasure) {
		gErasure = erasure;
		gErasedLevel = 'cases';
		$('#erased_back').removeClass('d-none');
		$('#erased_where').text(erasure.surveyName + ' - ' + erasure.erasedAt);
		erasedGet('/surveyKPI/erased/' + encodeURIComponent(erasure.id), function(cases) {
			var rows = cases.map(function(c) {
				var counts = [];
				Object.keys(c.eventCounts || {}).sort().forEach(function(k) {
					counts.push(k + ': ' + c.eventCounts[k]);
				});
				var $tr = $('<tr>');
				$tr.append(td(c.thread), td(c.created), td(c.closed),
					td(c.closingStatus), td((c.owners || []).join(', ')), td(counts.join(', ')));
				var $btn = $('<button type="button" class="btn btn-sm btn-outline-primary">').text(localise.set["c_history"]);
				$btn.on('click', function() {
					showHistory(erasure, c);
				});
				$tr.append($('<td>').append($btn));
				return $tr;
			});
			$('#erased_content').empty().append(erasedTable([localise.set["er_case"], localise.set["c_created"],
				localise.set["c_closed"], localise.set["c_status"], localise.set["er_owners"], localise.set["c_events"], ''], rows));
		});
	}

	function showHistory(erasure, c) {
		gErasedLevel = 'history';
		$('#erased_back').removeClass('d-none');
		$('#erased_where').text(erasure.surveyName + ' - ' + c.thread);
		erasedGet('/surveyKPI/erased/' + encodeURIComponent(erasure.id) + '/history?thread=' + encodeURIComponent(c.thread), function(events) {
			var rows = events.map(function(e) {
				var questions = [];
				(e.changes || []).forEach(function(ch) {
					var q = ch.displayName || ch.col || ch.name;
					if(q && questions.indexOf(q) < 0) {
						questions.push(q);
					}
				});
				var $tr = $('<tr>');
				$tr.append(td(e.eventTime), td(e.event), td(e.status), td(e.userName || e.agent),
					td(questions.join(', ')), td(e.description));
				return $tr;
			});
			$('#erased_content').empty().append(erasedTable([localise.set["er_when"], localise.set["c_event"],
				localise.set["c_status"], localise.set["c_user"], localise.set["c_questions"], localise.set["c_desc"]], rows));
		});
	}

	function getLogUrl() {
		var usageMsec = $('#logMonth').data("DateTimePicker").date(),
			d = new Date(usageMsec),
			month = d.getMonth() + 1,
			year = d.getFullYear();
		return "/surveyKPI/api/log?year=" + year + "&month=" + month + "&tz=" + encodeURIComponent(globals.gTimezone);
	}

	function addMonth() {
		var usageMsec = $('#logMonth').data("DateTimePicker").date();
		var d = new Date(usageMsec);
		var month = d.getMonth();
		var year = d.getFullYear();
		if(month == 11) {
			d.setMonth(0);
			d.setFullYear(year + 1);
		} else {
			d.setMonth(month + 1);
		}
		$('#logMonth').data("DateTimePicker").date(d);
	}

	function subtractMonth() {
		var usageMsec = $('#logMonth').data("DateTimePicker").date();
		var d = new Date(usageMsec);
		var month = d.getMonth();
		var year = d.getFullYear();
		if(month == 0) {
			d.setMonth(11);
			d.setFullYear(year - 1);
		} else {
			d.setMonth(month -1);
		}
		$('#logMonth').data("DateTimePicker").date(d);
	}

});
